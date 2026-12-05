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

#include <chrono>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>
#include <thread>

int main() {
#ifdef _WIN32
    _putenv_s("LUXORA_AI_API_KEY", "");
    _putenv_s("LUXORA_OPENAI_API_KEY", "");
    _putenv_s("LUXORA_AI_BASE_URL", "");
#else
    unsetenv("LUXORA_AI_API_KEY");
    unsetenv("LUXORA_OPENAI_API_KEY");
    unsetenv("LUXORA_AI_BASE_URL");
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

    server.stop();
    serverThread.join();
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

    std::cout << "Luxora API configuration and .env tests passed.\n";
    return 0;
}
