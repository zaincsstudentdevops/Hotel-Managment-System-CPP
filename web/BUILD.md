# Local web dashboard build and run

The web server and dashboard use C++17, MSYS2 UCRT64 GCC, MariaDB Connector/C,
OpenSSL, cpp-httplib 0.18.3, and nlohmann/json 3.12.0. The header-only web
dependencies and their MIT license files are in `third_party/`.

Start the XAMPP MariaDB service and make sure the existing
`hotel_management` database and six tables are available. The C++ server uses
the same database connection configuration and `HotelBackend::loadAll()` as
the console application.

From PowerShell in the project root, build the separate web executable:

```powershell
C:\msys64\ucrt64\bin\g++.exe -std=c++17 -Wall -Wextra -pedantic -DCPPHTTPLIB_OPENSSL_SUPPORT -Iinclude -Ithird_party -IC:\msys64\ucrt64\include\mariadb web\server_main.cpp web\http_api.cpp web\luxora_ai.cpp src\*.cpp -LC:\msys64\ucrt64\lib -lmariadb -lssl -lcrypto -lcrypt32 -lws2_32 -o hotel_web_ucrt64.exe
```

Run it from the project root so it can find `frontend/`:

```powershell
.\hotel_web_ucrt64.exe
```

Open `http://127.0.0.1:8080` in a browser. The server binds to loopback only;
the original console executable and build task remain separate. Use one
interface at a time because each process holds its own in-memory snapshot.
The `/api/health` endpoint checks the live MariaDB connection as well as the
HTTP server and returns `503` if the database is unavailable.

## Luxora AI configuration

Luxora AI streams responses from an OpenAI-compatible Chat Completions API
using server-side function calling. `LUXORA_AI_BASE_URL` and `LUXORA_AI_MODEL`
allow a compatible provider or model to be selected without rebuilding. The
default is OpenAI. Web search uses real DuckDuckGo results and does not require
a separate search API subscription. The backend verifies TLS certificates,
keeps provider credentials out of the browser, and reports missing
credentials, connection failures, provider errors, and rate limits.

The backend reads `.env` from the project root when it starts. Copy
`.env.example` to `.env` and replace the placeholder with your own provider
key. Keep `.env` local; it is ignored by Git. Existing process environment
variables take precedence over values in `.env`.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env and set LUXORA_AI_API_KEY to your provider key.
.\hotel_web_ucrt64.exe
```

You can instead configure the key in the backend process environment:

```powershell
$env:LUXORA_AI_API_KEY = "your provider API key"
.\hotel_web_ucrt64.exe
```

In either case, start the executable from the project root and restart it
after changing configuration. The browser never receives or stores the key.
For the default provider, create an OpenAI API key and enable API billing on
that account. Other providers must expose a compatible
`/chat/completions` endpoint with streaming and tool calling. Restart the
server after changing environment variables.

The assistant chooses when to search the web or read hotel data. Hotel tools
use controlled `HotelBackend` methods and expose only the data needed for an
answer. Customer contact and identity-document fields are never supplied to
the AI. Hotel operations are read-only; record changes must use the existing
management workflows.

The endpoint's missing-key and input-validation behavior can be tested without
MariaDB or an OpenAI account:

```powershell
C:\msys64\ucrt64\bin\g++.exe -std=c++17 -Wall -Wextra -pedantic -DCPPHTTPLIB_OPENSSL_SUPPORT -Iinclude -Ithird_party -IC:\msys64\ucrt64\include\mariadb web\luxora_ai_test.cpp web\luxora_ai.cpp src\*.cpp -LC:\msys64\ucrt64\lib -lmariadb -lssl -lcrypto -lcrypt32 -lws2_32 -o luxora_ai_test.exe
.\luxora_ai_test.exe
```

## Windows desktop launch

The desktop experience is Chrome app mode, not a native Windows application.
It uses the same local C++ server and keeps ordinary browser access at
`http://127.0.0.1:8080`.

1. Start MySQL/MariaDB from the XAMPP Control Panel.
2. Build `hotel_web_ucrt64.exe` using the command above.
3. Run the launcher from PowerShell in the project root:

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\launch-hotel-dashboard.ps1
   ```

   The execution-policy override applies only to this PowerShell process; it
   does not change the computer's saved policy. The launcher checks TCP
   access to MariaDB on `127.0.0.1:3306`, reuses a responding dashboard server
   or starts the existing executable from the project root, waits for its
   health endpoint, adds MSYS2 UCRT64's `bin` folder to the child process
   search path when present, then opens Chrome with
   `--app=http://127.0.0.1:8080`. It does not install software or stop Chrome,
   MariaDB, or unrelated processes. If port 8080 is occupied by another
   service, it reports the conflict instead of terminating it.
4. To create a Windows desktop shortcut, run
   `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\create-hotel-dashboard-shortcut.ps1`
   yourself. It asks before replacing an existing shortcut. No desktop changes
   occur until this setup script is run.
5. To stop a server started by the launcher, run
   `stop-hotel-dashboard.ps1`. It verifies the recorded PID, executable path,
   and process start time before stopping that one server process. If the
   server was started manually or by VS Code, stop it in its terminal with
   Ctrl+C. Chrome and MariaDB remain running.

Launcher logs and its process record are kept under
`%LOCALAPPDATA%\HavenHotelDashboard`. If Chrome is not installed in a standard
Windows location, open the URL above in a browser manually.

## Local visual assets

The room-category and hotel-pool photographs are stored under
`frontend/assets/`; no external image host is needed at runtime. Room photos
are illustrative because the existing schema does not associate an image with
a room. Sources and license reference are listed in
`frontend/assets/IMAGE-CREDITS.txt`.
