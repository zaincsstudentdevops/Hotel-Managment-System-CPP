#include <cpp-httplib/httplib.h>
#include <nlohmann/json.hpp>

#include "ActionStack.h"
#include "CustomerLinkedList.h"
#include "Database.h"
#include "Hotel.h"
#include "HotelBackend.h"
#include "ReservationLinkedList.h"
#include "WaitingQueue.h"
#include "luxora_ai.h"

#include <algorithm>
#include <chrono>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

int main() {
#ifdef _WIN32
    _putenv_s("LUXORA_AI_API_KEY", "");
    _putenv_s("LUXORA_OPENAI_API_KEY", "");
    _putenv_s("LUXORA_AI_BASE_URL", "");
    _putenv_s("AI_PROVIDER", "");
    _putenv_s("OLLAMA_BASE_URL", "");
    _putenv_s("OLLAMA_MODEL", "");
#else
    unsetenv("LUXORA_AI_API_KEY");
    unsetenv("LUXORA_OPENAI_API_KEY");
    unsetenv("LUXORA_AI_BASE_URL");
    unsetenv("AI_PROVIDER");
    unsetenv("OLLAMA_BASE_URL");
    unsetenv("OLLAMA_MODEL");
#endif

    Database database;
    Hotel hotel;
    CustomerLinkedList customers;
    ReservationLinkedList reservations;
    WaitingQueue waitingList;
    ActionStack actionHistory;
    HotelBackend backend(
        database, hotel, customers, reservations, waitingList, actionHistory
    );

    httplib::Server server;
    registerLuxoraAiRoutes(server, backend);
    const int port = server.bind_to_any_port("127.0.0.1");
    if (port == 0) {
        std::cerr << "Could not bind the Luxora route test server.\n";
        return 1;
    }

    std::thread serverThread([&server] {
        server.listen_after_bind();
    });
    for (int attempt = 0; attempt < 100 && !server.is_running(); ++attempt) {
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }

    httplib::Client client("127.0.0.1", port);
    const auto status = client.Get("/api/luxora/status");
    const auto chat = client.Post(
        "/api/luxora/chat",
        R"({"message":"What rooms are available?"})",
        "application/json"
    );
    const bool missingKeyGuidance =
        chat && chat->body.find(".env") != std::string::npos;
    const auto invalid = client.Post(
        "/api/luxora/chat",
        R"({"message":""})",
        "application/json"
    );

 #ifdef _WIN32
    _putenv_s("LUXORA_AI_API_KEY", "test-key-not-used");
    _putenv_s("LUXORA_AI_BASE_URL", "http://invalid.example/v1");
 #else
    setenv("LUXORA_AI_API_KEY", "test-key-not-used", 1);
    setenv("LUXORA_AI_BASE_URL", "http://invalid.example/v1", 1);
 #endif
    const auto invalidConfigStatus = client.Get("/api/luxora/status");
    const auto invalidConfigChat = client.Post(
        "/api/luxora/chat",
        R"({"message":"This must not contact a provider."})",
        "application/json"
    );

    const std::filesystem::path environmentDirectory =
        std::filesystem::temp_directory_path() /
        ("luxora-env-test-" + std::to_string(
            std::chrono::steady_clock::now().time_since_epoch().count()
        ));
    std::filesystem::create_directory(environmentDirectory);
    const std::filesystem::path environmentFile =
        environmentDirectory / ".env";
    {
        std::ofstream output(environmentFile);
        output << "# Luxora configuration test\n"
               << "LUXORA_AI_API_KEY=\"dotenv-test-key\"\n"
               << "LUXORA_AI_MODEL=gpt-4o-mini # default model\n"
               << "LUXORA_AI_BASE_URL=https://api.openai.com/v1\n";
    }
#ifdef _WIN32
    _putenv_s("LUXORA_AI_API_KEY", "");
    _putenv_s("LUXORA_AI_BASE_URL", "");
#else
    unsetenv("LUXORA_AI_API_KEY");
    unsetenv("LUXORA_AI_BASE_URL");
#endif
    std::string environmentError;
    const bool environmentLoaded =
        loadLuxoraEnvironment(environmentFile.string(), environmentError) &&
        std::getenv("LUXORA_AI_API_KEY") != nullptr &&
        std::string(std::getenv("LUXORA_AI_API_KEY")) == "dotenv-test-key";
    const auto dotenvStatus = client.Get("/api/luxora/status");
    const bool dotenvStatusConfigured =
        dotenvStatus && dotenvStatus->status == 200 &&
        nlohmann::json::parse(dotenvStatus->body).value("ai_configured", false) &&
        dotenvStatus->body.find("dotenv-test-key") == std::string::npos;
#ifdef _WIN32
    _putenv_s("LUXORA_AI_API_KEY", "process-env-key");
#else
    setenv("LUXORA_AI_API_KEY", "process-env-key", 1);
#endif
    std::string precedenceError;
    const bool processEnvironmentWins =
        loadLuxoraEnvironment(environmentFile.string(), precedenceError) &&
        std::string(std::getenv("LUXORA_AI_API_KEY")) == "process-env-key";
#ifdef _WIN32
    _putenv_s("LUXORA_AI_API_KEY", "");
    _putenv_s("LUXORA_OPENAI_API_KEY", "legacy-process-key");
#else
    unsetenv("LUXORA_AI_API_KEY");
    setenv("LUXORA_OPENAI_API_KEY", "legacy-process-key", 1);
#endif
    std::string legacyPrecedenceError;
    const bool legacyLoaded =
        loadLuxoraEnvironment(environmentFile.string(), legacyPrecedenceError);
    const char* primaryKeyAfterLegacyLoad =
        std::getenv("LUXORA_AI_API_KEY");
    const bool legacyProcessEnvironmentWins =
        legacyLoaded &&
        (primaryKeyAfterLegacyLoad == nullptr ||
         primaryKeyAfterLegacyLoad[0] == '\0') &&
        std::string(std::getenv("LUXORA_OPENAI_API_KEY")) ==
            "legacy-process-key";

    httplib::Server ollamaServer;
    std::mutex requestMutex;
    std::vector<nlohmann::json> ollamaRequests;
    ollamaServer.Get("/api/tags", [](const httplib::Request&,
                                    httplib::Response& response) {
        response.set_content(
            R"({"models":[{"name":"integration-test"},{"name":"integration-test-alt"}]})",
            "application/json"
        );
    });
    ollamaServer.Post("/api/chat",
        [&requestMutex, &ollamaRequests](
            const httplib::Request& request, httplib::Response& response) {
            const auto body = nlohmann::json::parse(request.body);
            {
                std::lock_guard<std::mutex> lock(requestMutex);
                ollamaRequests.push_back(body);
            }
            if (body.value("model", std::string()) == "not-installed") {
                response.status = 404;
                response.set_content(R"({"error":"model not found"})",
                                     "application/json");
                return;
            }
            bool receivedTool = false;
            for (const auto& message : body["messages"]) {
                if (message.value("role", std::string()) == "tool") {
                    receivedTool = true;
                }
            }
            std::string content = "Mock local response.";
            if (body["messages"].back()["content"] == "trigger tool" &&
                !receivedTool) {
                content =
                    "```json\n{\"name\":\"hotel_overview\","
                    "\"arguments\":{}}\n```";
            } else if (receivedTool) {
                content = "Verified hotel tool response.";
            } else if (body["messages"].back()["content"] ==
                       "history check") {
                content = "Conversation history received.";
            }
            const nlohmann::json result = {
                {"model", body.value("model", std::string())},
                {"message", {{"role", "assistant"}, {"content", content}}},
                {"done", true}
            };
            response.set_content(result.dump() + '\n',
                                 "application/x-ndjson");
        }
    );
    const int ollamaPort = ollamaServer.bind_to_any_port("127.0.0.1");
    if (ollamaPort == 0) {
        std::cerr << "Could not bind the mock Ollama server.\n";
        return 1;
    }
    std::thread ollamaThread([&ollamaServer] {
        ollamaServer.listen_after_bind();
    });
    for (int attempt = 0; attempt < 100 && !ollamaServer.is_running(); ++attempt) {
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
#ifdef _WIN32
    _putenv_s("AI_PROVIDER", "ollama");
    _putenv_s("OLLAMA_BASE_URL",
              ("http://127.0.0.1:" + std::to_string(ollamaPort)).c_str());
    _putenv_s("OLLAMA_MODEL", "integration-test");
    _putenv_s("LUXORA_AI_API_KEY", "");
    _putenv_s("LUXORA_OPENAI_API_KEY", "");
    _putenv_s("LUXORA_AI_BASE_URL", "");
#else
    setenv("AI_PROVIDER", "ollama", 1);
    setenv("OLLAMA_BASE_URL",
           ("http://127.0.0.1:" + std::to_string(ollamaPort)).c_str(), 1);
    setenv("OLLAMA_MODEL", "integration-test", 1);
    unsetenv("LUXORA_AI_API_KEY");
    unsetenv("LUXORA_OPENAI_API_KEY");
    unsetenv("LUXORA_AI_BASE_URL");
#endif
    const auto ollamaStatus = client.Get("/api/luxora/status");
    const bool ollamaConfigured =
        ollamaStatus && ollamaStatus->status == 200 &&
        nlohmann::json::parse(ollamaStatus->body)
            .value("ai_configured", false) &&
        nlohmann::json::parse(ollamaStatus->body)
            .value("provider", std::string()) == "Ollama (local)";
    const auto ollamaGreeting = client.Post(
        "/api/luxora/chat", R"({"message":"Hello Luxora."})",
        "application/json"
    );
    const bool ollamaStreamsAnswer =
        ollamaGreeting && ollamaGreeting->status == 200 &&
        ollamaGreeting->body.find("Mock local response.") != std::string::npos &&
        ollamaGreeting->body.find("event: done") != std::string::npos;
    const auto sourceQuestion = client.Post(
        "/api/luxora/chat",
        R"({"message":"Explain the Room class using source code."})",
        "application/json"
    );
    bool sourceContextHasRoomEvidence = false;
    bool sourceContextExcludesUnrequestedHotelFacts = false;
    {
        std::lock_guard<std::mutex> lock(requestMutex);
        if (!ollamaRequests.empty()) {
            const auto& messages = ollamaRequests.back()["messages"];
            const std::string systemMessage =
                messages.front().value("content", std::string());
            sourceContextHasRoomEvidence =
                systemMessage.find("[include/Room.h:") != std::string::npos &&
                systemMessage.find("[src/Room.cpp:") != std::string::npos;
            sourceContextExcludesUnrequestedHotelFacts =
                systemMessage.find(
                    "Verified hotel data from the read-only HotelBackend"
                ) == std::string::npos;
        }
    }
    const bool ollamaSourceEvidence =
        sourceQuestion && sourceQuestion->status == 200 &&
        sourceQuestion->body.find("\"source_code_used\":true") !=
            std::string::npos &&
        sourceQuestion->body.find("\"path\":\"include/Room.h\"") !=
            std::string::npos &&
        sourceQuestion->body.find("\"path\":\"src/Room.cpp\"") !=
            std::string::npos &&
        sourceContextHasRoomEvidence && sourceContextExcludesUnrequestedHotelFacts;
    if (!ollamaSourceEvidence) {
        std::cerr << "Source checks: response="
                  << (sourceQuestion && sourceQuestion->status == 200)
                  << ", header-path="
                  << (sourceQuestion &&
                      sourceQuestion->body.find("\"path\":\"include/Room.h\"") !=
                          std::string::npos)
                  << ", implementation-path="
                  << (sourceQuestion &&
                      sourceQuestion->body.find("\"path\":\"src/Room.cpp\"") !=
                          std::string::npos)
                  << ", source-context=" << sourceContextHasRoomEvidence
                  << ", no-hotel-context="
                  << sourceContextExcludesUnrequestedHotelFacts << ".\n";
        const std::size_t done =
            sourceQuestion ? sourceQuestion->body.find("event: done") :
                std::string::npos;
        if (done != std::string::npos) {
            std::cerr << sourceQuestion->body.substr(done) << "\n";
        }
    }
    const auto ollamaTool = client.Post(
        "/api/luxora/chat", R"({"message":"trigger tool"})",
        "application/json"
    );
    const bool pseudoToolExecuted =
        ollamaTool && ollamaTool->status == 200 &&
        ollamaTool->body.find("Verified hotel tool response.") !=
            std::string::npos &&
        ollamaTool->body.find("\"name\":\"hotel_overview\"") ==
            std::string::npos;
    const auto ollamaHistory = client.Post(
        "/api/luxora/chat",
        R"({"message":"history check","history":[{"role":"user","content":"remember blue"},{"role":"assistant","content":"I remember."}]})",
        "application/json"
    );
    bool historySentToOllama = false;
    {
        std::lock_guard<std::mutex> lock(requestMutex);
        if (!ollamaRequests.empty()) {
            const auto& messages = ollamaRequests.back()["messages"];
            historySentToOllama = std::any_of(
                messages.begin(), messages.end(),
                [](const nlohmann::json& message) {
                    return message.value("content", std::string()) ==
                           "remember blue";
                }
            );
        }
    }
    const bool ollamaHistoryWorks =
        ollamaHistory && ollamaHistory->status == 200 &&
        ollamaHistory->body.find("Conversation history received.") !=
            std::string::npos && historySentToOllama;
    const auto invalidOllamaHistory = client.Post(
        "/api/luxora/chat",
        R"({"message":"invalid history","history":[{"role":"system","content":"not allowed"}]})",
        "application/json"
    );
    const bool invalidHistoryRejected =
        invalidOllamaHistory && invalidOllamaHistory->status == 400 &&
        nlohmann::json::parse(invalidOllamaHistory->body)
            .value("code", std::string()) == "invalid_history";
    const auto newConversation = client.Post(
        "/api/luxora/chat", R"({"message":"fresh conversation"})",
        "application/json"
    );
    bool newConversationHasNoPriorTurns = false;
    {
        std::lock_guard<std::mutex> lock(requestMutex);
        if (!ollamaRequests.empty()) {
            const auto& messages = ollamaRequests.back()["messages"];
            newConversationHasNoPriorTurns = messages.size() == 2 &&
                messages.back().value("content", std::string()) ==
                    "fresh conversation";
        }
    }
    const bool newConversationWorks =
        newConversation && newConversation->status == 200 &&
        newConversationHasNoPriorTurns;
#ifdef _WIN32
    _putenv_s("OLLAMA_MODEL", "integration-test-alt");
#else
    setenv("OLLAMA_MODEL", "integration-test-alt", 1);
#endif
    const auto switchedModel = client.Post(
        "/api/luxora/chat", R"({"message":"switch model"})",
        "application/json"
    );
    bool alternateModelUsed = false;
    {
        std::lock_guard<std::mutex> lock(requestMutex);
        alternateModelUsed = !ollamaRequests.empty() &&
            ollamaRequests.back().value("model", std::string()) ==
                "integration-test-alt";
    }
    const bool modelCanBeChanged =
        switchedModel && switchedModel->status == 200 && alternateModelUsed;
#ifdef _WIN32
    _putenv_s("OLLAMA_MODEL", "not-installed");
#else
    setenv("OLLAMA_MODEL", "not-installed", 1);
#endif
    const auto missingOllamaModel = client.Post(
        "/api/luxora/chat", R"({"message":"test unavailable model"})",
        "application/json"
    );
    const bool unavailableModelReported =
        missingOllamaModel &&
        missingOllamaModel->status == 200 &&
        missingOllamaModel->body.find("not installed") != std::string::npos;
#ifdef _WIN32
    _putenv_s("OLLAMA_BASE_URL", "http://127.0.0.1:1");
#else
    setenv("OLLAMA_BASE_URL", "http://127.0.0.1:1", 1);
#endif
    const auto unavailableOllama = client.Post(
        "/api/luxora/chat", R"({"message":"test unavailable server"})",
        "application/json"
    );
    const bool unavailableServerReported =
        unavailableOllama &&
        unavailableOllama->status == 200 &&
        unavailableOllama->body.find("Start Ollama") != std::string::npos;

    server.stop();
    serverThread.join();
    ollamaServer.stop();
    ollamaThread.join();
    std::filesystem::remove(environmentFile);
    std::filesystem::remove(environmentDirectory);

    if (!status || status->status != 200 ||
        nlohmann::json::parse(status->body).value("ai_configured", true) ||
        !nlohmann::json::parse(status->body)
             .value("internet_search_available", false)) {
        std::cerr << "Luxora status did not report unconfigured AI correctly.\n";
        return 1;
    }
    if (!chat || chat->status != 503 ||
        nlohmann::json::parse(chat->body).value("code", "") !=
            "ai_not_configured" || !missingKeyGuidance) {
        std::cerr << "Luxora chat did not reject a missing API key explicitly.\n";
        return 1;
    }
    if (!invalid || invalid->status != 400) {
        std::cerr << "Luxora chat did not validate an empty message.\n";
        return 1;
    }
    if (!invalidConfigStatus || invalidConfigStatus->status != 200 ||
        nlohmann::json::parse(invalidConfigStatus->body)
            .value("ai_configured", true)) {
        std::cerr << "Luxora status accepted an invalid provider URL.\n";
        return 1;
    }
    if (!invalidConfigChat || invalidConfigChat->status != 503 ||
        nlohmann::json::parse(invalidConfigChat->body).value("code", "") !=
            "ai_configuration_error") {
        std::cerr << "Luxora chat did not reject invalid provider configuration.\n";
        return 1;
    }
    if (!environmentLoaded || !dotenvStatusConfigured ||
        !processEnvironmentWins || !legacyProcessEnvironmentWins) {
        std::cerr << "Luxora did not load .env configuration securely or "
                     "preserve process environment precedence.\n";
        return 1;
    }
    if (!ollamaConfigured || !ollamaStreamsAnswer || !pseudoToolExecuted ||
        !ollamaSourceEvidence || !ollamaHistoryWorks ||
        !invalidHistoryRejected || !newConversationWorks ||
        !modelCanBeChanged ||
        !unavailableModelReported || !unavailableServerReported) {
        std::cerr << "Ollama checks: configured=" << ollamaConfigured
                  << ", streaming=" << ollamaStreamsAnswer
                  << ", tool=" << pseudoToolExecuted
                  << ", source-evidence=" << ollamaSourceEvidence
                  << ", history=" << ollamaHistoryWorks
                  << ", invalid-history=" << invalidHistoryRejected
                  << ", new-conversation=" << newConversationWorks
                  << ", model-switch=" << modelCanBeChanged
                  << ", missing-model=" << unavailableModelReported
                  << ", unavailable-server=" << unavailableServerReported
                  << ".\n";
        std::cerr << "Luxora Ollama chat, tools, history, model switching, or "
                     "unavailable-provider handling failed.\n";
        return 1;
    }

    std::cout << "Luxora API configuration and .env tests passed.\n";
    return 0;
}
