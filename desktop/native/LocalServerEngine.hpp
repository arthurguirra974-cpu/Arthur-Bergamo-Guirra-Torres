#pragma once

#ifndef WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY
#define WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY 4
#endif

namespace sapekas_local {

constexpr int IDR_APP_PACK = 102;

struct PackedAssetEntry {
    std::string route;
    std::string mime;
    const uint8_t* data = nullptr;
    uint32_t length = 0;
};

struct ApiResponse {
    int status = 200;
    std::string body = "{}";
};

inline std::string ToLowerStr(std::string s) {
    for (char& c : s) c = (char)std::tolower((unsigned char)c);
    return s;
}

inline std::string SanitizeHeaderToken(const std::string& raw) {
    std::string out;
    out.reserve(raw.size());
    for (char c : raw) {
        if ((unsigned char)c >= 0x20 && c != '\r' && c != '\n') {
            out.push_back(c);
        }
    }
    return out;
}

// ============================================================================
// Online Backend URL Config & WinHTTP Proxy (Zero Secrets Inside Executable)
// ============================================================================

inline std::wstring g_remoteBackendUrl = L"http://localhost:3000";

inline void SetRemoteBackendUrl(const std::wstring& rawUrl) {
    std::wstring trimmed = rawUrl;
    while (!trimmed.empty() && (trimmed.back() == L'/' || trimmed.back() == L' ' || trimmed.back() == L'\t')) {
        trimmed.pop_back();
    }
    if (trimmed.rfind(L"https://", 0) == 0 || trimmed.rfind(L"http://", 0) == 0) {
        g_remoteBackendUrl = trimmed;
    } else {
        g_remoteBackendUrl = L"http://localhost:3000";
    }
}

inline bool ProxyRequestToBackend(
    const std::string& method,
    const std::string& path,
    const std::string& bearerToken,
    const std::string& body,
    ApiResponse& outRes
) {
    if (g_remoteBackendUrl.empty()) {
        return false;
    }

    URL_COMPONENTSW uc = {};
    wchar_t scheme[16] = {};
    wchar_t host[256] = {};
    wchar_t urlPath[512] = {};
    uc.dwStructSize = sizeof(uc);
    uc.lpszScheme = scheme;
    uc.dwSchemeLength = 16;
    uc.lpszHostName = host;
    uc.dwHostNameLength = 256;
    uc.lpszUrlPath = urlPath;
    uc.dwUrlPathLength = 512;

    if (!WinHttpCrackUrl(g_remoteBackendUrl.c_str(), (DWORD)g_remoteBackendUrl.size(), 0, &uc)) {
        return false;
    }
    if (uc.dwHostNameLength == 0 ||
        (uc.nScheme != INTERNET_SCHEME_HTTP && uc.nScheme != INTERNET_SCHEME_HTTPS)) {
        return false;
    }

    std::wstring basePrefix(urlPath, uc.dwUrlPathLength);
    while (!basePrefix.empty() && basePrefix.back() == L'/') {
        basePrefix.pop_back();
    }
    std::wstring fullPath = basePrefix + Utf8ToWide(path);
    if (fullPath.empty()) {
        fullPath = L"/";
    }

    HINTERNET hSession = WinHttpOpen(
        L"SapekasOptimizer/2.2",
        WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_NO_PROXY_NAME,
        WINHTTP_NO_PROXY_BYPASS,
        0
    );
    if (!hSession) {
        hSession = WinHttpOpen(
            L"SapekasOptimizer/2.2",
            WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
            WINHTTP_NO_PROXY_NAME,
            WINHTTP_NO_PROXY_BYPASS,
            0
        );
    }
    if (!hSession) {
        return false;
    }

    WinHttpSetTimeouts(hSession, 4000, 5000, 5000, 10000);

    HINTERNET hConnect = WinHttpConnect(hSession, host, uc.nPort, 0);
    if (!hConnect) {
        WinHttpCloseHandle(hSession);
        return false;
    }

    std::wstring wMethod = Utf8ToWide(method);
    DWORD reqFlags = (uc.nScheme == INTERNET_SCHEME_HTTPS) ? WINHTTP_FLAG_SECURE : 0;
    HINTERNET hRequest = WinHttpOpenRequest(
        hConnect,
        wMethod.c_str(),
        fullPath.c_str(),
        nullptr,
        WINHTTP_NO_REFERER,
        WINHTTP_DEFAULT_ACCEPT_TYPES,
        reqFlags
    );
    if (!hRequest) {
        WinHttpCloseHandle(hConnect);
        WinHttpCloseHandle(hSession);
        return false;
    }

    std::wstring headers = L"X-Sapekas-Client: desktop-webview2\r\n";
    headers += L"Accept: application/json\r\n";
    if (!body.empty() || method == "POST") {
        headers += L"Content-Type: application/json\r\n";
    }
    if (!bearerToken.empty()) {
        std::string safeToken = SanitizeHeaderToken(bearerToken);
        if (!safeToken.empty()) {
            headers += L"Authorization: Bearer " + Utf8ToWide(safeToken) + L"\r\n";
        }
    }

    BOOL sendOk = WinHttpSendRequest(
        hRequest,
        headers.c_str(),
        (DWORD)headers.size(),
        body.empty() ? WINHTTP_NO_REQUEST_DATA : (LPVOID)body.data(),
        (DWORD)body.size(),
        (DWORD)body.size(),
        0
    );
    if (!sendOk || !WinHttpReceiveResponse(hRequest, nullptr)) {
        WinHttpCloseHandle(hRequest);
        WinHttpCloseHandle(hConnect);
        WinHttpCloseHandle(hSession);
        return false;
    }

    DWORD statusCode = 0;
    DWORD statusSize = sizeof(statusCode);
    if (!WinHttpQueryHeaders(
            hRequest,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            WINHTTP_HEADER_NAME_BY_INDEX,
            &statusCode,
            &statusSize,
            WINHTTP_NO_HEADER_INDEX)) {
        WinHttpCloseHandle(hRequest);
        WinHttpCloseHandle(hConnect);
        WinHttpCloseHandle(hSession);
        return false;
    }

    std::string respBody;
    constexpr size_t kMaxRespBytes = 1024 * 1024;
    for (;;) {
        DWORD avail = 0;
        if (!WinHttpQueryDataAvailable(hRequest, &avail) || avail == 0) {
            break;
        }
        if (respBody.size() + avail > kMaxRespBytes) {
            avail = (DWORD)(kMaxRespBytes - respBody.size());
            if (avail == 0) break;
        }
        std::string chunk(avail, '\0');
        DWORD bytesRead = 0;
        if (!WinHttpReadData(hRequest, &chunk[0], avail, &bytesRead) || bytesRead == 0) {
            break;
        }
        chunk.resize(bytesRead);
        respBody.append(chunk);
    }

    WinHttpCloseHandle(hRequest);
    WinHttpCloseHandle(hConnect);
    WinHttpCloseHandle(hSession);

    if (statusCode == 0 || statusCode >= 502) {
        return false;
    }

    size_t firstNonWs = respBody.find_first_not_of(" \t\r\n");
    if (firstNonWs == std::string::npos ||
        (respBody[firstNonWs] != '{' && respBody[firstNonWs] != '[')) {
        return false;
    }

    outRes.status = (int)statusCode;
    outRes.body = respBody;
    return true;
}

// ============================================================================
// Embedded SPKPAK1 Asset Pack Loader
// ============================================================================

inline std::vector<PackedAssetEntry> g_packEntries;
inline bool g_packLoaded = false;

inline bool LoadEmbeddedAppPack(HINSTANCE hInst) {
    if (g_packLoaded) return !g_packEntries.empty();
    g_packLoaded = true;

    HRSRC res = FindResourceW(hInst, MAKEINTRESOURCEW(IDR_APP_PACK), RT_RCDATA);
    if (!res) return false;
    DWORD totalSize = SizeofResource(hInst, res);
    HGLOBAL loaded = LoadResource(hInst, res);
    if (!loaded || totalSize < 12) return false;
    const uint8_t* base = static_cast<const uint8_t*>(LockResource(loaded));
    if (!base) return false;
    if (std::memcmp(base, "SPKPAK1\0", 8) != 0) return false;

    uint32_t entryCount = 0;
    std::memcpy(&entryCount, base + 8, sizeof(uint32_t));
    if (entryCount == 0 || entryCount > 4096) return false;

    size_t cursor = 12;
    std::vector<PackedAssetEntry> parsed;
    parsed.reserve(entryCount);

    for (uint32_t i = 0; i < entryCount; ++i) {
        if (cursor + 12 > totalSize) return false;
        uint16_t pathLen = 0;
        uint16_t mimeLen = 0;
        uint32_t dataOffset = 0;
        uint32_t dataLength = 0;
        std::memcpy(&pathLen, base + cursor, 2);
        std::memcpy(&mimeLen, base + cursor + 2, 2);
        std::memcpy(&dataOffset, base + cursor + 4, 4);
        std::memcpy(&dataLength, base + cursor + 8, 4);
        cursor += 12;

        if (cursor + pathLen + mimeLen > totalSize) return false;
        if ((uint64_t)dataOffset + (uint64_t)dataLength > totalSize) return false;

        PackedAssetEntry e;
        e.route.assign(reinterpret_cast<const char*>(base + cursor), pathLen);
        e.mime.assign(reinterpret_cast<const char*>(base + cursor + pathLen), mimeLen);
        e.data = base + dataOffset;
        e.length = dataLength;
        parsed.push_back(std::move(e));
        cursor += pathLen + mimeLen;
    }

    g_packEntries = std::move(parsed);
    return !g_packEntries.empty();
}

inline const PackedAssetEntry* FindPackedAsset(const std::string& rawTarget) {
    std::string clean = rawTarget;
    size_t q = clean.find('?');
    if (q != std::string::npos) clean.resize(q);
    if (clean.empty() || clean == "/") clean = "/index.html";

    for (const auto& e : g_packEntries) {
        if (e.route == clean) return &e;
    }
    if (clean.rfind("/api/", 0) != 0) {
        for (const auto& e : g_packEntries) {
            if (e.route == "/index.html") return &e;
        }
    }
    return nullptr;
}

// ============================================================================
// Local API Router (WinHTTP Online Auth Proxy + Native Desktop Capabilities)
// ============================================================================

inline ApiResponse HandleLocalApiRequest(
    const std::string& method,
    const std::string& path,
    const std::string& bearerToken,
    const std::string& body
) {
    // Strictly block admin & browser-only endpoints inside the client .exe
    if (path == "/api/auth/bootstrap-admin" ||
        path == "/api/auth/admin-key-claim" ||
        path == "/api/auth/login" ||
        path == "/api/auth/activate" ||
        path.rfind("/api/keys", 0) == 0 ||
        path.rfind("/api/download/", 0) == 0) {
        static const char kAdminBlockedJson[] =
            "{\"error\":\"Acesso administrativo disponível apenas no painel web.\"}";
        return { 403, kAdminBlockedJson };
    }

    if (path.rfind("/api/native/crosshair", 0) == 0) {
        static const char kNativeCrosshairOk[] = "{\"ok\":true,\"mode\":\"native-desktop\"}";
        return { 200, kNativeCrosshairOk };
    }

    // Online-proxied client authentication & backend health routes
    if ((method == "GET" && path == "/api/health") ||
        (method == "GET" && path == "/api/auth/status") ||
        (method == "POST" && path == "/api/auth/key-login") ||
        (method == "GET" && path == "/api/auth/me") ||
        (method == "POST" && path == "/api/auth/logout")) {
        ApiResponse proxyRes;
        if (ProxyRequestToBackend(method, path, bearerToken, body, proxyRes)) {
            return proxyRes;
        }
        if (method == "GET" && path == "/api/auth/status") {
            static const char kOfflineStatusJson[] =
                "{\"needsAdminSetup\":false,\"envAdminKeyConfigured\":false,\"backendOnline\":false,\"offline\":true}";
            return { 200, kOfflineStatusJson };
        }
        static const char kOfflineErrJson[] =
            "{\"error\":\"Servidor online temporariamente indisponível. Verifique sua conexão ou tente novamente em instantes.\",\"offline\":true,\"backendOnline\":false}";
        return { 503, kOfflineErrJson };
    }

    static const char kRouteNotFoundJson[] = "{\"error\":\"Rota não encontrada.\"}";
    return { 404, kRouteNotFoundJson };
}

// ============================================================================
// Embedded WinSock2 Loopback HTTP/1.1 Server (127.0.0.1:<ephemeralPort>)
// ============================================================================

inline SOCKET g_listenSock = INVALID_SOCKET;
inline HANDLE g_serverThread = nullptr;
inline std::atomic<bool> g_serverRunning{ false };
inline uint16_t g_serverPort = 0;
inline bool g_wsaStarted = false;

inline void SendAll(SOCKET sock, const char* data, size_t len) {
    size_t sent = 0;
    while (sent < len) {
        int chunk = (int)std::min<size_t>(len - sent, 65536);
        int rc = send(sock, data + sent, chunk, 0);
        if (rc <= 0) break;
        sent += (size_t)rc;
    }
}

inline void SendHttpResponse(
    SOCKET sock,
    int statusCode,
    const std::string& contentType,
    const uint8_t* bodyData,
    size_t bodyLen
) {
    const char* statusText = "OK";
    if (statusCode == 201) statusText = "Created";
    else if (statusCode == 400) statusText = "Bad Request";
    else if (statusCode == 401) statusText = "Unauthorized";
    else if (statusCode == 403) statusText = "Forbidden";
    else if (statusCode == 404) statusText = "Not Found";
    else if (statusCode == 429) statusText = "Too Many Requests";
    else if (statusCode == 500) statusText = "Internal Server Error";
    else if (statusCode == 502) statusText = "Bad Gateway";
    else if (statusCode == 503) statusText = "Service Unavailable";
    else if (statusCode == 504) statusText = "Gateway Timeout";

    std::string header =
        "HTTP/1.1 " + std::to_string(statusCode) + " " + statusText + "\r\n" +
        "Content-Type: " + contentType + "\r\n" +
        "Content-Length: " + std::to_string(bodyLen) + "\r\n" +
        "Cache-Control: no-store\r\n" +
        "X-Content-Type-Options: nosniff\r\n" +
        "X-Frame-Options: DENY\r\n" +
        "Referrer-Policy: no-referrer\r\n" +
        "Connection: close\r\n\r\n";
    SendAll(sock, header.data(), header.size());
    if (bodyData && bodyLen > 0) {
        SendAll(sock, reinterpret_cast<const char*>(bodyData), bodyLen);
    }
}

inline DWORD WINAPI HttpClientWorkerProc(LPVOID lpParam) {
    SOCKET clientSock = (SOCKET)(uintptr_t)lpParam;
    DWORD timeoutMs = 15000;
    setsockopt(clientSock, SOL_SOCKET, SO_RCVTIMEO, (const char*)&timeoutMs, sizeof(timeoutMs));

    std::string reqBuf;
    reqBuf.reserve(4096);
    char tmp[4096];
    size_t headerEnd = std::string::npos;

    while (reqBuf.size() < 65536) {
        int n = recv(clientSock, tmp, sizeof(tmp), 0);
        if (n <= 0) break;
        reqBuf.append(tmp, (size_t)n);
        headerEnd = reqBuf.find("\r\n\r\n");
        if (headerEnd != std::string::npos) break;
    }

    if (headerEnd == std::string::npos) {
        closesocket(clientSock);
        return 0;
    }

    std::string headerBlock = reqBuf.substr(0, headerEnd);
    std::string reqBody = reqBuf.substr(headerEnd + 4);

    // Parse request line: METHOD /path HTTP/1.1
    size_t lineEnd = headerBlock.find("\r\n");
    std::string reqLine = (lineEnd == std::string::npos) ? headerBlock : headerBlock.substr(0, lineEnd);
    size_t sp1 = reqLine.find(' ');
    size_t sp2 = (sp1 == std::string::npos) ? std::string::npos : reqLine.find(' ', sp1 + 1);
    std::string method = (sp1 == std::string::npos) ? "GET" : reqLine.substr(0, sp1);
    std::string target = (sp1 == std::string::npos || sp2 == std::string::npos)
        ? "/"
        : reqLine.substr(sp1 + 1, sp2 - sp1 - 1);

    // Parse Host, Origin, Sec-Fetch-Site, Content-Length, Authorization headers
    size_t contentLength = 0;
    std::string bearerToken;
    std::string hostHeader;
    std::string originHeader;
    std::string secFetchSite;
    std::istringstream hStream(headerBlock);
    std::string hLine;
    std::getline(hStream, hLine); // skip request line
    while (std::getline(hStream, hLine)) {
        if (!hLine.empty() && hLine.back() == '\r') hLine.pop_back();
        size_t colon = hLine.find(':');
        if (colon == std::string::npos) continue;
        std::string hName = ToLowerStr(hLine.substr(0, colon));
        std::string hVal = hLine.substr(colon + 1);
        size_t firstNonWs = hVal.find_first_not_of(" \t");
        hVal = (firstNonWs == std::string::npos) ? "" : hVal.substr(firstNonWs);
        if (hName == "content-length") {
            contentLength = (size_t)std::strtoul(hVal.c_str(), nullptr, 10);
            if (contentLength > 65536) contentLength = 65536;
        } else if (hName == "authorization") {
            if (hVal.size() > 7 && ToLowerStr(hVal.substr(0, 7)) == "bearer ") {
                bearerToken = hVal.substr(7);
            }
        } else if (hName == "host") {
            hostHeader = ToLowerStr(hVal);
        } else if (hName == "origin") {
            originHeader = ToLowerStr(hVal);
        } else if (hName == "sec-fetch-site") {
            secFetchSite = ToLowerStr(hVal);
        }
    }

    // Enforce strict loopback Host/Origin policy against DNS rebinding & cross-origin requests
    std::string expectedHost = "127.0.0.1:" + std::to_string(g_serverPort);
    std::string expectedOrigin = "http://" + expectedHost;
    bool hostValid = (!hostHeader.empty() && hostHeader == expectedHost);
    bool originValid = (originHeader.empty() || originHeader == expectedOrigin);
    bool fetchSiteValid = (secFetchSite != "cross-site");
    if (!hostValid || !originValid || !fetchSiteValid) {
        static const char kForbidden[] = "{\"error\":\"Origem não autorizada.\"}";
        SendHttpResponse(
            clientSock,
            403,
            "application/json; charset=utf-8",
            reinterpret_cast<const uint8_t*>(kForbidden),
            sizeof(kForbidden) - 1
        );
        shutdown(clientSock, SD_SEND);
        closesocket(clientSock);
        return 0;
    }

    while (reqBody.size() < contentLength) {
        int n = recv(clientSock, tmp, sizeof(tmp), 0);
        if (n <= 0) break;
        reqBody.append(tmp, (size_t)n);
    }
    if (reqBody.size() > contentLength) {
        reqBody.resize(contentLength);
    }

    std::string cleanPath = target;
    size_t qPos = cleanPath.find('?');
    if (qPos != std::string::npos) cleanPath.resize(qPos);

    if (cleanPath.rfind("/api/", 0) == 0) {
        ApiResponse apiRes = HandleLocalApiRequest(method, cleanPath, bearerToken, reqBody);
        SendHttpResponse(
            clientSock,
            apiRes.status,
            "application/json; charset=utf-8",
            reinterpret_cast<const uint8_t*>(apiRes.body.data()),
            apiRes.body.size()
        );
    } else {
        const PackedAssetEntry* asset = FindPackedAsset(cleanPath);
        if (asset) {
            SendHttpResponse(clientSock, 200, asset->mime, asset->data, asset->length);
        } else {
            static const char kNotFound[] = "Asset not found";
            SendHttpResponse(
                clientSock,
                404,
                "text/plain; charset=utf-8",
                reinterpret_cast<const uint8_t*>(kNotFound),
                sizeof(kNotFound) - 1
            );
        }
    }

    shutdown(clientSock, SD_SEND);
    closesocket(clientSock);
    return 0;
}

inline DWORD WINAPI HttpAcceptLoopProc(LPVOID) {
    while (g_serverRunning.load()) {
        SOCKET clientSock = accept(g_listenSock, nullptr, nullptr);
        if (clientSock == INVALID_SOCKET) {
            if (!g_serverRunning.load()) break;
            Sleep(10);
            continue;
        }
        HANDLE hWorker = CreateThread(
            nullptr,
            0,
            HttpClientWorkerProc,
            reinterpret_cast<LPVOID>((uintptr_t)clientSock),
            0,
            nullptr
        );
        if (hWorker) {
            CloseHandle(hWorker);
        } else {
            closesocket(clientSock);
        }
    }
    return 0;
}

inline bool StartLocalLoopbackServer(HINSTANCE hInst, std::wstring& outBaseUrl) {
    if (!LoadEmbeddedAppPack(hInst)) {
        return false;
    }

    WSADATA wsa = {};
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
        return false;
    }
    g_wsaStarted = true;

    SOCKET sock = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (sock == INVALID_SOCKET) {
        return false;
    }

    BOOL yes = TRUE;
    setsockopt(sock, SOL_SOCKET, SO_REUSEADDR, (const char*)&yes, sizeof(yes));

    sockaddr_in addr = {};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK); // Strictly 127.0.0.1 only
    addr.sin_port = 0; // Ephemeral free port chosen by Windows

    if (bind(sock, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0) {
        closesocket(sock);
        return false;
    }

    int addrLen = sizeof(addr);
    if (getsockname(sock, reinterpret_cast<sockaddr*>(&addr), &addrLen) != 0) {
        closesocket(sock);
        return false;
    }

    if (listen(sock, 32) != 0) {
        closesocket(sock);
        return false;
    }

    g_listenSock = sock;
    g_serverPort = ntohs(addr.sin_port);
    g_serverRunning.store(true);
    g_serverThread = CreateThread(nullptr, 0, HttpAcceptLoopProc, nullptr, 0, nullptr);
    outBaseUrl = L"http://127.0.0.1:" + std::to_wstring(g_serverPort) + L"/";
    return g_serverThread != nullptr;
}

inline void StopLocalLoopbackServer() {
    g_serverRunning.store(false);
    if (g_listenSock != INVALID_SOCKET) {
        closesocket(g_listenSock);
        g_listenSock = INVALID_SOCKET;
    }
    if (g_serverThread) {
        WaitForSingleObject(g_serverThread, 500);
        CloseHandle(g_serverThread);
        g_serverThread = nullptr;
    }
    if (g_wsaStarted) {
        WSACleanup();
        g_wsaStarted = false;
    }
}

} // namespace sapekas_local
