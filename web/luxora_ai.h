#ifndef LUXORA_AI_H
#define LUXORA_AI_H

#include <string>

namespace httplib {
class Server;
}

class HotelBackend;

bool loadLuxoraEnvironment(const std::string& path, std::string& error);
void registerLuxoraAiRoutes(httplib::Server& server, HotelBackend& backend);

#endif
