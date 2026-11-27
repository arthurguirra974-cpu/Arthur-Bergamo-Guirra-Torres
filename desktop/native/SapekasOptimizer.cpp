#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif

#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <winhttp.h>
#include <objbase.h>
#include <shlobj.h>
#include <shellapi.h>
#include <shlwapi.h>
#include <tlhelp32.h>
#include <gdiplus.h>
#include <algorithm>
#include <atomic>
#include <cctype>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <cwctype>
#include <functional>
#include <sstream>
#include <string>
#include <vector>

#include "EventToken.h"
#include "WebView2.h"

namespace {

constexpr int IDR_WEBVIEW2_LOADER = 101;
constexpr int IDI_APP_ICON = 1;
constexpr int OVERLAY_CANVAS_SIZE = 220;
constexpr UINT_PTR TIMER_TOPMOST_ID = 1;
constexpr int HOTKEY_ID_TOGGLE = 0x534B;
constexpr UINT WM_SAPEKAS_TASK_DONE = WM_APP + 42;

constexpr DWORD SAPEKAS_EX_OVERLAY =
    WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;

constexpr wchar_t kMainWindowClass[] = L"SapekasOptimizerMainWnd";
constexpr wchar_t kOverlayWindowClass[] = L"SapekasMiraOverlayWnd";
constexpr wchar_t kMainWindowTitle[] = L"SapekasOptimizer";

// Patched dynamically inside the PE image by server/windowsExeGenerator.ts
// Contains ONLY the online backend URL (zero server secrets).
struct SapekasEmbeddedConfig {
    char magic[32];
    wchar_t panelUrl[512];
};

static volatile SapekasEmbeddedConfig g_embeddedConfig = {
    "SAPEKAS_NATIVE_CONFIG_V4",
    L"http://localhost:3000"
};

std::wstring ReadEmbeddedPanelUrl() {
    wchar_t buf[512];
    for (size_t i = 0; i < 511; ++i) {
        wchar_t ch = g_embeddedConfig.panelUrl[i];
        buf[i] = ch;
        if (ch == L'\0') {
            return std::wstring(buf);
        }
    }
    buf[511] = L'\0';
    return std::wstring(buf);
}

struct CrosshairConfig {
    bool enabled = false;
    std::string style = "cross-dot";
    std::string colorHex = "#facc15";
    int size = 14;
    int thickness = 3;
    int gap = 6;
    int opacity = 100;
    bool outline = true;
    int outlineWidth = 1;
    bool centerDot = true;
    int dotSize = 3;
    int offsetX = 0;
    int offsetY = 0;
    std::string hotkey = "F8";
};

int ClampInt(int v, int lo, int hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
}

double ClampDouble(double v, double lo, double hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
}

std::string WideToUtf8(const std::wstring& w) {
    if (w.empty()) return "";
    int needed = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), nullptr, 0, nullptr, nullptr);
    if (needed <= 0) return "";
    std::string out(needed, '\0');
    WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), &out[0], needed, nullptr, nullptr);
    return out;
}

std::wstring Utf8ToWide(const std::string& s) {
    if (s.empty()) return L"";
    int needed = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), nullptr, 0);
    if (needed <= 0) return L"";
    std::wstring out(needed, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), &out[0], needed);
    return out;
}

std::string EscapeJsonString(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 8);
    for (char c : s) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if ((unsigned char)c >= 0x20) out.push_back(c);
                break;
        }
    }
    return out;
}

// Lightweight JSON key extractor tailored to Sapekas WebView2 bridge payloads
bool FindJsonKeyValuePos(const std::string& json, const char* key, size_t& valPos) {
    std::string needle = std::string("\"") + key + "\"";
    size_t pos = 0;
    while ((pos = json.find(needle, pos)) != std::string::npos) {
        size_t after = pos + needle.size();
        while (after < json.size() && (json[after] == ' ' || json[after] == '\t' || json[after] == '\r' || json[after] == '\n')) {
            ++after;
        }
        if (after < json.size() && json[after] == ':') {
            ++after;
            while (after < json.size() && (json[after] == ' ' || json[after] == '\t' || json[after] == '\r' || json[after] == '\n')) {
                ++after;
            }
            valPos = after;
            return true;
        }
        pos = after;
    }
    return false;
}

std::string JsonGetString(const std::string& json, const char* key, const std::string& fallback) {
    size_t p = 0;
    if (!FindJsonKeyValuePos(json, key, p) || p >= json.size() || json[p] != '"') {
        return fallback;
    }
    ++p;
    std::string out;
    while (p < json.size()) {
        char c = json[p++];
        if (c == '\\' && p < json.size()) {
            out.push_back(json[p++]);
        } else if (c == '"') {
            return out;
        } else {
            out.push_back(c);
        }
    }
    return fallback;
}

bool JsonGetBool(const std::string& json, const char* key, bool fallback) {
    size_t p = 0;
    if (!FindJsonKeyValuePos(json, key, p) || p >= json.size()) {
        return fallback;
    }
    if (json.compare(p, 4, "true") == 0) return true;
    if (json.compare(p, 5, "false") == 0) return false;
    return fallback;
}

int JsonGetInt(const std::string& json, const char* key, int fallback) {
    size_t p = 0;
    if (!FindJsonKeyValuePos(json, key, p) || p >= json.size()) {
        return fallback;
    }
    char* endPtr = nullptr;
    double d = std::strtod(json.c_str() + p, &endPtr);
    if (endPtr == json.c_str() + p) return fallback;
    return (int)std::llround(d);
}

double JsonGetDouble(const std::string& json, const char* key, double fallback) {
    size_t p = 0;
    if (!FindJsonKeyValuePos(json, key, p) || p >= json.size()) {
        return fallback;
    }
    char* endPtr = nullptr;
    double d = std::strtod(json.c_str() + p, &endPtr);
    if (endPtr == json.c_str() + p) return fallback;
    return d;
}

std::vector<std::string> JsonGetStringArray(const std::string& json, const char* key) {
    std::vector<std::string> result;
    size_t p = 0;
    if (!FindJsonKeyValuePos(json, key, p) || p >= json.size() || json[p] != '[') {
        return result;
    }
    ++p;
    while (p < json.size()) {
        while (p < json.size() && (json[p] == ' ' || json[p] == ',' || json[p] == '\r' || json[p] == '\n' || json[p] == '\t')) {
            ++p;
        }
        if (p >= json.size() || json[p] == ']') break;
        if (json[p] == '"') {
            ++p;
            std::string item;
            while (p < json.size()) {
                char c = json[p++];
                if (c == '\\' && p < json.size()) {
                    item.push_back(json[p++]);
                } else if (c == '"') {
                    break;
                } else {
                    item.push_back(c);
                }
            }
            if (!item.empty()) result.push_back(item);
        } else {
            ++p;
        }
    }
    return result;
}

std::wstring GetLocalAppDataSubdir(const wchar_t* sub) {
    wchar_t appData[MAX_PATH] = {};
    if (SUCCEEDED(SHGetFolderPathW(nullptr, CSIDL_LOCAL_APPDATA, nullptr, SHGFP_TYPE_CURRENT, appData))) {
        std::wstring base = std::wstring(appData) + L"\\SapekasOptimizer";
        CreateDirectoryW(base.c_str(), nullptr);
        if (sub && sub[0] != L'\0') {
            std::wstring full = base + L"\\" + sub;
            CreateDirectoryW(full.c_str(), nullptr);
            return full;
        }
        return base;
    }
    return L".";
}

#include "LocalServerEngine.hpp"

// ============================================================================
// Native Windows Optimization Engine (Registry, Backup/Restore, UAC, Commands)
// ============================================================================

bool IsProcessElevated() {
    BOOL elevated = FALSE;
    HANDLE token = nullptr;
    if (OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token)) {
        TOKEN_ELEVATION te = {};
        DWORD len = 0;
        if (GetTokenInformation(token, TokenElevation, &te, sizeof(te), &len)) {
            elevated = te.TokenIsElevated;
        }
        CloseHandle(token);
    }
    return elevated != FALSE;
}

DWORD RunSilentProcess(const std::wstring& commandLine, DWORD timeoutMs = 45000) {
    STARTUPINFOW si = {};
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_HIDE;
    PROCESS_INFORMATION pi = {};
    std::vector<wchar_t> cmdBuf(commandLine.begin(), commandLine.end());
    cmdBuf.push_back(L'\0');

    if (!CreateProcessW(
            nullptr,
            cmdBuf.data(),
            nullptr,
            nullptr,
            FALSE,
            CREATE_NO_WINDOW | DETACHED_PROCESS,
            nullptr,
            nullptr,
            &si,
            &pi)) {
        return 1;
    }

    WaitForSingleObject(pi.hProcess, timeoutMs);
    DWORD exitCode = 1;
    GetExitCodeProcess(pi.hProcess, &exitCode);
    CloseHandle(pi.hProcess);
    CloseHandle(pi.hThread);
    return exitCode;
}

std::wstring GetBackupIniPath() {
    return GetLocalAppDataSubdir(nullptr) + L"\\reg-backups.ini";
}

std::wstring MakeBackupEntrySection(HKEY root, const wchar_t* subKey, const wchar_t* valueName) {
    std::wstring prefix = (root == HKEY_LOCAL_MACHINE) ? L"HKLM\\" : L"HKCU\\";
    std::wstring raw = prefix + subKey + L"::" + (valueName ? valueName : L"(default)");
    // Replace brackets or special INI chars cleanly
    for (wchar_t& ch : raw) {
        if (ch == L'[' || ch == L']' || ch == L'=') ch = L'_';
    }
    return raw;
}

void BackupRegistryValueOnce(HKEY root, const wchar_t* subKey, const wchar_t* valueName) {
    std::wstring ini = GetBackupIniPath();
    std::wstring sec = MakeBackupEntrySection(root, subKey, valueName);
    wchar_t probe[16] = {};
    if (GetPrivateProfileStringW(sec.c_str(), L"saved", L"", probe, 16, ini.c_str()) > 0) {
        return; // Preserve user's original state before first Sapekas change
    }

    HKEY hKey = nullptr;
    LONG openRes = RegOpenKeyExW(root, subKey, 0, KEY_QUERY_VALUE, &hKey);
    if (openRes != ERROR_SUCCESS) {
        WritePrivateProfileStringW(sec.c_str(), L"saved", L"1", ini.c_str());
        WritePrivateProfileStringW(sec.c_str(), L"existed", L"0", ini.c_str());
        return;
    }

    DWORD type = 0;
    BYTE data[512] = {};
    DWORD dataSize = sizeof(data);
    LONG qRes = RegQueryValueExW(hKey, valueName, nullptr, &type, data, &dataSize);
    RegCloseKey(hKey);

    if (qRes != ERROR_SUCCESS) {
        WritePrivateProfileStringW(sec.c_str(), L"saved", L"1", ini.c_str());
        WritePrivateProfileStringW(sec.c_str(), L"existed", L"0", ini.c_str());
        return;
    }

    WritePrivateProfileStringW(sec.c_str(), L"saved", L"1", ini.c_str());
    WritePrivateProfileStringW(sec.c_str(), L"existed", L"1", ini.c_str());
    if (type == REG_DWORD && dataSize >= sizeof(DWORD)) {
        DWORD val = *(DWORD*)data;
        wchar_t buf[32];
        std::swprintf(buf, 32, L"%lu", (unsigned long)val);
        WritePrivateProfileStringW(sec.c_str(), L"type", L"DWORD", ini.c_str());
        WritePrivateProfileStringW(sec.c_str(), L"val", buf, ini.c_str());
    } else if (type == REG_SZ) {
        WritePrivateProfileStringW(sec.c_str(), L"type", L"SZ", ini.c_str());
        WritePrivateProfileStringW(sec.c_str(), L"val", reinterpret_cast<const wchar_t*>(data), ini.c_str());
    }
}

bool WriteRegDwordWithBackup(HKEY root, const wchar_t* subKey, const wchar_t* valueName, DWORD value) {
    BackupRegistryValueOnce(root, subKey, valueName);
    HKEY hKey = nullptr;
    LONG res = RegCreateKeyExW(root, subKey, 0, nullptr, REG_OPTION_NON_VOLATILE, KEY_SET_VALUE | KEY_QUERY_VALUE, nullptr, &hKey, nullptr);
    if (res != ERROR_SUCCESS || !hKey) return false;
    res = RegSetValueExW(hKey, valueName, 0, REG_DWORD, reinterpret_cast<const BYTE*>(&value), sizeof(value));
    RegCloseKey(hKey);
    return res == ERROR_SUCCESS;
}

bool WriteRegSzWithBackup(HKEY root, const wchar_t* subKey, const wchar_t* valueName, const wchar_t* value) {
    BackupRegistryValueOnce(root, subKey, valueName);
    HKEY hKey = nullptr;
    LONG res = RegCreateKeyExW(root, subKey, 0, nullptr, REG_OPTION_NON_VOLATILE, KEY_SET_VALUE | KEY_QUERY_VALUE, nullptr, &hKey, nullptr);
    if (res != ERROR_SUCCESS || !hKey) return false;
    DWORD byteLen = (DWORD)((std::wcslen(value) + 1) * sizeof(wchar_t));
    res = RegSetValueExW(hKey, valueName, 0, REG_SZ, reinterpret_cast<const BYTE*>(value), byteLen);
    RegCloseKey(hKey);
    return res == ERROR_SUCCESS;
}

bool RestoreRegistryValue(HKEY root, const wchar_t* subKey, const wchar_t* valueName, bool hasDefaultDword, DWORD defaultDword, const wchar_t* defaultSz = nullptr) {
    std::wstring ini = GetBackupIniPath();
    std::wstring sec = MakeBackupEntrySection(root, subKey, valueName);
    wchar_t saved[16] = {};
    wchar_t existed[16] = {};
    if (GetPrivateProfileStringW(sec.c_str(), L"saved", L"", saved, 16, ini.c_str()) > 0 && saved[0] == L'1') {
        GetPrivateProfileStringW(sec.c_str(), L"existed", L"0", existed, 16, ini.c_str());
        if (existed[0] == L'0') {
            HKEY hKey = nullptr;
            if (RegOpenKeyExW(root, subKey, 0, KEY_SET_VALUE, &hKey) == ERROR_SUCCESS) {
                RegDeleteValueW(hKey, valueName);
                RegCloseKey(hKey);
            }
            WritePrivateProfileStringW(sec.c_str(), nullptr, nullptr, ini.c_str());
            return true;
        }
        wchar_t typeBuf[16] = {};
        wchar_t valBuf[512] = {};
        GetPrivateProfileStringW(sec.c_str(), L"type", L"", typeBuf, 16, ini.c_str());
        GetPrivateProfileStringW(sec.c_str(), L"val", L"", valBuf, 512, ini.c_str());
        if (std::wcscmp(typeBuf, L"DWORD") == 0) {
            DWORD restoredVal = (DWORD)std::wcstoul(valBuf, nullptr, 10);
            HKEY hKey = nullptr;
            if (RegCreateKeyExW(root, subKey, 0, nullptr, REG_OPTION_NON_VOLATILE, KEY_SET_VALUE, nullptr, &hKey, nullptr) == ERROR_SUCCESS) {
                LONG r = RegSetValueExW(hKey, valueName, 0, REG_DWORD, reinterpret_cast<const BYTE*>(&restoredVal), sizeof(restoredVal));
                RegCloseKey(hKey);
                WritePrivateProfileStringW(sec.c_str(), nullptr, nullptr, ini.c_str());
                return r == ERROR_SUCCESS;
            }
        } else if (std::wcscmp(typeBuf, L"SZ") == 0) {
            HKEY hKey = nullptr;
            if (RegCreateKeyExW(root, subKey, 0, nullptr, REG_OPTION_NON_VOLATILE, KEY_SET_VALUE, nullptr, &hKey, nullptr) == ERROR_SUCCESS) {
                DWORD byteLen = (DWORD)((std::wcslen(valBuf) + 1) * sizeof(wchar_t));
                LONG r = RegSetValueExW(hKey, valueName, 0, REG_SZ, reinterpret_cast<const BYTE*>(valBuf), byteLen);
                RegCloseKey(hKey);
                WritePrivateProfileStringW(sec.c_str(), nullptr, nullptr, ini.c_str());
                return r == ERROR_SUCCESS;
            }
        }
    }

    // Fallback: apply documented Windows default when no prior snapshot exists
    HKEY hKey = nullptr;
    if (hasDefaultDword) {
        if (RegCreateKeyExW(root, subKey, 0, nullptr, REG_OPTION_NON_VOLATILE, KEY_SET_VALUE, nullptr, &hKey, nullptr) == ERROR_SUCCESS) {
            LONG r = RegSetValueExW(hKey, valueName, 0, REG_DWORD, reinterpret_cast<const BYTE*>(&defaultDword), sizeof(defaultDword));
            RegCloseKey(hKey);
            return r == ERROR_SUCCESS;
        }
        return false;
    }
    if (defaultSz != nullptr) {
        if (RegCreateKeyExW(root, subKey, 0, nullptr, REG_OPTION_NON_VOLATILE, KEY_SET_VALUE, nullptr, &hKey, nullptr) == ERROR_SUCCESS) {
            DWORD byteLen = (DWORD)((std::wcslen(defaultSz) + 1) * sizeof(wchar_t));
            LONG r = RegSetValueExW(hKey, valueName, 0, REG_SZ, reinterpret_cast<const BYTE*>(defaultSz), byteLen);
            RegCloseKey(hKey);
            return r == ERROR_SUCCESS;
        }
        return false;
    }
    if (RegOpenKeyExW(root, subKey, 0, KEY_SET_VALUE, &hKey) == ERROR_SUCCESS) {
        RegDeleteValueW(hKey, valueName);
        RegCloseKey(hKey);
    }
    return true;
}

bool RegKeyExists(HKEY root, const wchar_t* subKey) {
    HKEY hKey = nullptr;
    if (RegOpenKeyExW(root, subKey, 0, KEY_QUERY_VALUE, &hKey) == ERROR_SUCCESS) {
        RegCloseKey(hKey);
        return true;
    }
    return false;
}

bool IsValidOptimizationId(const std::string& id) {
    static const char* const kIds[] = {
        "power-high-perf", "win32-priority", "kernel-zero-input-lag",
        "power-throttling-off", "pcie-aspm-usb-suspend", "windows-game-mode",
        "gpu-hags", "mmcss-games-priority", "disable-gamedvr", "gpu-auto-vendor",
        "mem-management", "mouse-1to1", "net-tcp-stack", "net-nagle-safe",
        "net-throttling-qos", "sys-services-bloat", "sys-vbs-off"
    };
    for (const char* k : kIds) {
        if (id == k) return true;
    }
    return false;
}

bool IsValidRamPreset(int gb) {
    return gb == 4 || gb == 6 || gb == 8 || gb == 12 || gb == 16 || gb == 32;
}

bool IsValidDnsId(const std::string& id) {
    return id == "cloudflare" || id == "google" || id == "quad9" || id == "dhcp" || id == "winsock-reset";
}

bool IsValidCleanupId(const std::string& id) {
    static const char* const kIds[] = {
        "clean-user-temp", "clean-win-temp", "clean-prefetch",
        "clean-explorer-thumbs", "clean-wu-cache", "clean-recycle-bin",
        "clean-dns", "clean-browsers"
    };
    for (const char* k : kIds) {
        if (id == k) return true;
    }
    return false;
}

void ApplyNagleOnActiveInterfaces(bool apply) {
    const wchar_t* ifBase = L"SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces";
    HKEY hBase = nullptr;
    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, ifBase, 0, KEY_ENUMERATE_SUB_KEYS, &hBase) != ERROR_SUCCESS) {
        return;
    }
    wchar_t subName[256];
    DWORD idx = 0;
    while (true) {
        DWORD nameLen = 256;
        if (RegEnumKeyExW(hBase, idx++, subName, &nameLen, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) {
            break;
        }
        std::wstring fullSub = std::wstring(ifBase) + L"\\" + subName;
        HKEY hIf = nullptr;
        if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, fullSub.c_str(), 0, KEY_QUERY_VALUE | KEY_SET_VALUE, &hIf) == ERROR_SUCCESS) {
            wchar_t ipBuf[128] = {};
            DWORD ipSize = sizeof(ipBuf);
            DWORD type = 0;
            bool activeIf = false;
            if (RegQueryValueExW(hIf, L"DhcpIPAddress", nullptr, &type, (BYTE*)ipBuf, &ipSize) == ERROR_SUCCESS &&
                std::wcslen(ipBuf) > 0 && std::wcscmp(ipBuf, L"0.0.0.0") != 0) {
                activeIf = true;
            }
            if (!activeIf) {
                ipSize = sizeof(ipBuf);
                if (RegQueryValueExW(hIf, L"IPAddress", nullptr, &type, (BYTE*)ipBuf, &ipSize) == ERROR_SUCCESS &&
                    std::wcslen(ipBuf) > 0 && std::wcscmp(ipBuf, L"0.0.0.0") != 0) {
                    activeIf = true;
                }
            }
            RegCloseKey(hIf);

            if (activeIf) {
                if (apply) {
                    WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, fullSub.c_str(), L"TcpAckFrequency", 1);
                    WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, fullSub.c_str(), L"TCPNoDelay", 1);
                } else {
                    RestoreRegistryValue(HKEY_LOCAL_MACHINE, fullSub.c_str(), L"TcpAckFrequency", false, 0);
                    RestoreRegistryValue(HKEY_LOCAL_MACHINE, fullSub.c_str(), L"TCPNoDelay", false, 0);
                }
            }
        }
    }
    RegCloseKey(hBase);
}

bool ExecuteSingleOptimization(const std::string& id, bool apply, std::string& outMessage) {
    if (!IsValidOptimizationId(id)) {
        outMessage = "Identificador de otimizacao invalido.";
        return false;
    }

    if (id == "power-high-perf") {
        DWORD rc = RunSilentProcess(apply ? L"powercfg.exe /setactive SCHEME_MIN" : L"powercfg.exe /setactive SCHEME_BALANCED");
        if (rc != 0) {
            outMessage = "Nao foi possivel ajustar o plano de energia do Windows.";
            return false;
        }
        outMessage = apply ? "Plano Alto Desempenho ativado." : "Plano Balanceado restaurado.";
        return true;
    }

    if (id == "win32-priority") {
        const wchar_t* k = L"SYSTEM\\CurrentControlSet\\Control\\PriorityControl";
        bool ok = apply
            ? WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"Win32PrioritySeparation", 38)
            : RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"Win32PrioritySeparation", true, 2);
        outMessage = ok ? (apply ? "Prioridade em primeiro plano aplicada." : "Prioridade padrao restaurada.") : "Permissao negada ao ajustar PriorityControl.";
        return ok;
    }

    if (id == "kernel-zero-input-lag") {
        if (apply) {
            DWORD r1 = RunSilentProcess(L"bcdedit.exe /set useplatformtick yes");
            DWORD r2 = RunSilentProcess(L"bcdedit.exe /set disabledynamictick yes");
            bool ok = (r1 == 0 && r2 == 0);
            outMessage = ok ? "Timer do Kernel configurado (reinicie o PC para ativar)." : "Falha ao configurar bcdedit (verifique BitLocker/SecureBoot ou UAC).";
            return ok;
        } else {
            RunSilentProcess(L"bcdedit.exe /deletevalue useplatformtick");
            RunSilentProcess(L"bcdedit.exe /deletevalue disabledynamictick");
            outMessage = "Configuracao padrao do Timer do Kernel restaurada.";
            return true;
        }
    }

    if (id == "power-throttling-off") {
        const wchar_t* k = L"SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling";
        bool ok = apply
            ? WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"PowerThrottlingOff", 1)
            : RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"PowerThrottlingOff", false, 0);
        outMessage = ok ? (apply ? "Power Throttling desativado." : "Power Throttling restaurado.") : "Falha ao ajustar PowerThrottling.";
        return ok;
    }

    if (id == "pcie-aspm-usb-suspend") {
        if (apply) {
            RunSilentProcess(L"powercfg.exe /setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 0");
            RunSilentProcess(L"powercfg.exe /setacvalueindex SCHEME_CURRENT SUB_USB USBSELECTIVESUSPEND 0");
            RunSilentProcess(L"powercfg.exe /setactive SCHEME_CURRENT");
            outMessage = "Economia PCIe ASPM e suspensao seletiva USB desativadas.";
        } else {
            RunSilentProcess(L"powercfg.exe /setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 1");
            RunSilentProcess(L"powercfg.exe /setacvalueindex SCHEME_CURRENT SUB_USB USBSELECTIVESUSPEND 1");
            RunSilentProcess(L"powercfg.exe /setactive SCHEME_CURRENT");
            outMessage = "Economia PCIe e USB restauradas para o padrao.";
        }
        return true;
    }

    if (id == "windows-game-mode") {
        const wchar_t* k = L"Software\\Microsoft\\GameBar";
        bool ok = apply
            ? WriteRegDwordWithBackup(HKEY_CURRENT_USER, k, L"AutoGameModeEnabled", 1)
            : RestoreRegistryValue(HKEY_CURRENT_USER, k, L"AutoGameModeEnabled", true, 0);
        outMessage = ok ? (apply ? "Modo de Jogo do Windows ativado." : "Modo de Jogo restaurado.") : "Falha ao alterar GameBar.";
        return ok;
    }

    if (id == "gpu-hags") {
        const wchar_t* k = L"SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers";
        bool ok = apply
            ? WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"HwSchMode", 2)
            : RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"HwSchMode", true, 1);
        outMessage = ok ? (apply ? "Agendamento HAGS ativado (reinicie o PC)." : "HAGS restaurado para o padrao.") : "Falha ao alterar GraphicsDrivers.";
        return ok;
    }

    if (id == "mmcss-games-priority") {
        const wchar_t* kSys = L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile";
        const wchar_t* kGames = L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games";
        bool ok = true;
        if (apply) {
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, kSys, L"SystemResponsiveness", 0);
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, kGames, L"GPU Priority", 8);
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, kGames, L"Priority", 6);
            ok &= WriteRegSzWithBackup(HKEY_LOCAL_MACHINE, kGames, L"Scheduling Category", L"High");
            outMessage = ok ? "Prioridade MMCSS para jogos aplicada." : "Falha ao ajustar MMCSS.";
        } else {
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, kSys, L"SystemResponsiveness", true, 20);
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, kGames, L"GPU Priority", true, 8);
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, kGames, L"Priority", true, 2);
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, kGames, L"Scheduling Category", false, 0, L"Medium");
            outMessage = "Prioridade MMCSS restaurada.";
        }
        return ok;
    }

    if (id == "disable-gamedvr") {
        const wchar_t* k1 = L"System\\GameConfigStore";
        const wchar_t* k2 = L"Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR";
        const wchar_t* k3 = L"SOFTWARE\\Policies\\Microsoft\\Windows\\GameDVR";
        bool ok = true;
        if (apply) {
            ok &= WriteRegDwordWithBackup(HKEY_CURRENT_USER, k1, L"GameDVR_Enabled", 0);
            ok &= WriteRegDwordWithBackup(HKEY_CURRENT_USER, k2, L"AppCaptureEnabled", 0);
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k3, L"AllowGameDVR", 0);
            outMessage = ok ? "Xbox Game Bar / DVR desativado." : "Falha ao desativar GameDVR.";
        } else {
            ok &= RestoreRegistryValue(HKEY_CURRENT_USER, k1, L"GameDVR_Enabled", true, 1);
            ok &= RestoreRegistryValue(HKEY_CURRENT_USER, k2, L"AppCaptureEnabled", true, 1);
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, k3, L"AllowGameDVR", false, 0);
            outMessage = "Xbox Game Bar / DVR restaurado.";
        }
        return ok;
    }

    if (id == "gpu-auto-vendor") {
        bool hasNvidia = RegKeyExists(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\nvlddmkm");
        bool hasAmd = RegKeyExists(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\amdkmdag");
        bool ok = true;
        if (apply) {
            if (hasNvidia) {
                ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\nvlddmkm", L"PowerMizerEnable", 1);
                ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\nvlddmkm", L"PowerMizerLevel", 1);
                ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, L"SOFTWARE\\NVIDIA Corporation\\Global\\NVTweak", L"ShaderCache", 1);
                outMessage = "GPU NVIDIA detectada e otimizada (PowerMizer + Shader Cache).";
            } else if (hasAmd) {
                ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\amdkmdag", L"EnableUlps", 0);
                ok &= WriteRegDwordWithBackup(HKEY_CURRENT_USER, L"Software\\AMD\\DVR", L"AntiLagEnabled", 1);
                outMessage = "GPU AMD Radeon detectada e otimizada (ULPS OFF).";
            } else {
                ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers", L"HwSchMode", 2);
                outMessage = "Ajuste grafico global aplicado.";
            }
        } else {
            if (hasNvidia) {
                RestoreRegistryValue(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\nvlddmkm", L"PowerMizerEnable", false, 0);
                RestoreRegistryValue(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\nvlddmkm", L"PowerMizerLevel", false, 0);
            }
            if (hasAmd) {
                RestoreRegistryValue(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\amdkmdag", L"EnableUlps", true, 1);
            }
            outMessage = "Ajustes de GPU restaurados para o padrao.";
        }
        return ok;
    }

    if (id == "mem-management") {
        const wchar_t* k = L"SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management";
        bool ok = true;
        if (apply) {
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"DisablePagingExecutive", 1);
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"LargeSystemCache", 0);
            outMessage = ok ? "Gerenciamento de memoria em RAM fisica aplicado." : "Falha ao alterar Memory Management.";
        } else {
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"DisablePagingExecutive", true, 0);
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"LargeSystemCache", true, 0);
            outMessage = "Gerenciamento de memoria restaurado.";
        }
        return ok;
    }

    if (id == "mouse-1to1") {
        const wchar_t* k = L"Control Panel\\Mouse";
        bool ok = true;
        if (apply) {
            ok &= WriteRegSzWithBackup(HKEY_CURRENT_USER, k, L"MouseSpeed", L"0");
            ok &= WriteRegSzWithBackup(HKEY_CURRENT_USER, k, L"MouseThreshold1", L"0");
            ok &= WriteRegSzWithBackup(HKEY_CURRENT_USER, k, L"MouseThreshold2", L"0");
            int mouseParams[3] = { 0, 0, 0 };
            SystemParametersInfoW(SPI_SETMOUSE, 0, mouseParams, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE);
            outMessage = "Precisao do Mouse 1:1 (sem aceleracao) aplicada imediatamente.";
        } else {
            ok &= RestoreRegistryValue(HKEY_CURRENT_USER, k, L"MouseSpeed", false, 0, L"1");
            ok &= RestoreRegistryValue(HKEY_CURRENT_USER, k, L"MouseThreshold1", false, 0, L"6");
            ok &= RestoreRegistryValue(HKEY_CURRENT_USER, k, L"MouseThreshold2", false, 0, L"10");
            int mouseParams[3] = { 6, 10, 1 };
            SystemParametersInfoW(SPI_SETMOUSE, 0, mouseParams, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE);
            outMessage = "Configuracao padrao do mouse restaurada.";
        }
        return ok;
    }

    if (id == "net-tcp-stack") {
        if (apply) {
            RunSilentProcess(L"netsh.exe int tcp set global autotuninglevel=normal");
            RunSilentProcess(L"netsh.exe int tcp set global rss=enabled");
            outMessage = "Pilha TCP/IP otimizada (Autotuning Normal + RSS).";
        } else {
            RunSilentProcess(L"netsh.exe int tcp reset");
            outMessage = "Pilha TCP/IP restaurada.";
        }
        return true;
    }

    if (id == "net-nagle-safe") {
        const wchar_t* k = L"SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters";
        bool ok = true;
        if (apply) {
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"TCPNoDelay", 1);
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"Tcp1323Opts", 1);
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"DefaultTTL", 64);
            ApplyNagleOnActiveInterfaces(true);
            outMessage = "Nagle desativado nas interfaces ativas (TCPNoDelay).";
        } else {
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"TCPNoDelay", false, 0);
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"Tcp1323Opts", false, 0);
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"DefaultTTL", false, 0);
            ApplyNagleOnActiveInterfaces(false);
            outMessage = "Configuracoes de Nagle restauradas.";
        }
        return ok;
    }

    if (id == "net-throttling-qos") {
        const wchar_t* k1 = L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile";
        const wchar_t* k2 = L"SOFTWARE\\Policies\\Microsoft\\Windows\\Psched";
        bool ok = true;
        if (apply) {
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k1, L"NetworkThrottlingIndex", 0xFFFFFFFFu);
            ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k2, L"NonBestEffortLimit", 0);
            outMessage = "Network Throttling e reserva QoS 0% aplicados.";
        } else {
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, k1, L"NetworkThrottlingIndex", true, 10);
            ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, k2, L"NonBestEffortLimit", false, 0);
            outMessage = "Network Throttling e QoS restaurados.";
        }
        return ok;
    }

    if (id == "sys-services-bloat") {
        const wchar_t* svcs[] = { L"DiagTrack", L"SysMain", L"WerSvc", L"MapsBroker", L"RetailDemo" };
        for (const wchar_t* s : svcs) {
            if (apply) {
                RunSilentProcess(std::wstring(L"sc.exe stop ") + s);
                RunSilentProcess(std::wstring(L"sc.exe config ") + s + L" start= disabled");
            } else {
                RunSilentProcess(std::wstring(L"sc.exe config ") + s + L" start= demand");
            }
        }
        outMessage = apply ? "Servicos de telemetria e bloat pausados." : "Servicos restaurados para inicializacao manual.";
        return true;
    }

    if (id == "sys-vbs-off") {
        const wchar_t* k = L"SYSTEM\\CurrentControlSet\\Control\\DeviceGuard";
        bool ok = apply
            ? WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, k, L"EnableVirtualizationBasedSecurity", 0)
            : RestoreRegistryValue(HKEY_LOCAL_MACHINE, k, L"EnableVirtualizationBasedSecurity", true, 1);
        outMessage = ok ? (apply ? "VBS desativado (reinicie o PC)." : "VBS restaurado.") : "Falha ao alterar DeviceGuard.";
        return ok;
    }

    return false;
}

bool ExecuteRamPreset(int ramGb, bool apply, std::string& outMessage) {
    if (apply && !IsValidRamPreset(ramGb)) {
        outMessage = "Capacidade de RAM selecionada invalida.";
        return false;
    }
    const wchar_t* kCtrl = L"SYSTEM\\CurrentControlSet\\Control";
    const wchar_t* kMem = L"SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management";
    if (apply) {
        DWORD kbValue = (DWORD)ramGb * 1024u * 1024u;
        bool ok = true;
        ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, kCtrl, L"SvcHostSplitThresholdInKB", kbValue);
        ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, kMem, L"DisablePagingExecutive", 1);
        ok &= WriteRegDwordWithBackup(HKEY_LOCAL_MACHINE, kMem, L"LargeSystemCache", 0);
        outMessage = ok
            ? ("Otimizacao de memoria RAM (" + std::to_string(ramGb) + "GB) aplicada no sistema.")
            : "Falha ao gravar perfil de memoria RAM.";
        return ok;
    } else {
        bool ok = true;
        ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, kCtrl, L"SvcHostSplitThresholdInKB", true, 380000);
        ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, kMem, L"DisablePagingExecutive", true, 0);
        ok &= RestoreRegistryValue(HKEY_LOCAL_MACHINE, kMem, L"LargeSystemCache", true, 0);
        outMessage = "Configuracoes anteriores de memoria RAM restauradas.";
        return ok;
    }
}

bool ExecuteDnsAction(const std::string& dnsId, std::string& outMessage) {
    if (!IsValidDnsId(dnsId)) {
        outMessage = "Perfil DNS invalido.";
        return false;
    }
    if (dnsId == "winsock-reset") {
        RunSilentProcess(L"netsh.exe winsock reset");
        RunSilentProcess(L"ipconfig.exe /flushdns");
        outMessage = "Cache DNS e pilha Winsock redefinidos com sucesso.";
        return true;
    }
    std::wstring psCmd;
    if (dnsId == "cloudflare") {
        psCmd = L"powershell.exe -NoProfile -WindowStyle Hidden -Command \"Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('1.1.1.1','1.0.0.1') }\"";
        outMessage = "DNS Cloudflare (1.1.1.1) aplicado nos adaptadores ativos.";
    } else if (dnsId == "google") {
        psCmd = L"powershell.exe -NoProfile -WindowStyle Hidden -Command \"Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('8.8.8.8','8.8.4.4') }\"";
        outMessage = "DNS Google (8.8.8.8) aplicado nos adaptadores ativos.";
    } else if (dnsId == "quad9") {
        psCmd = L"powershell.exe -NoProfile -WindowStyle Hidden -Command \"Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('9.9.9.9','149.112.112.112') }\"";
        outMessage = "DNS Quad9 (9.9.9.9) aplicado nos adaptadores ativos.";
    } else {
        psCmd = L"powershell.exe -NoProfile -WindowStyle Hidden -Command \"Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses }\"";
        outMessage = "DNS automatico do provedor (DHCP) restaurado.";
    }
    DWORD rc = RunSilentProcess(psCmd);
    RunSilentProcess(L"ipconfig.exe /flushdns");
    return rc == 0;
}

void DeleteDirectoryContentsRecursive(const std::wstring& dirPath) {
    if (dirPath.size() < 6) return; // Guard against empty or drive-root paths
    std::wstring search = dirPath + L"\\*";
    WIN32_FIND_DATAW fd = {};
    HANDLE hFind = FindFirstFileW(search.c_str(), &fd);
    if (hFind == INVALID_HANDLE_VALUE) return;
    do {
        if (std::wcscmp(fd.cFileName, L".") == 0 || std::wcscmp(fd.cFileName, L"..") == 0) {
            continue;
        }
        std::wstring item = dirPath + L"\\" + fd.cFileName;
        if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) {
            DeleteDirectoryContentsRecursive(item);
            RemoveDirectoryW(item.c_str());
        } else {
            SetFileAttributesW(item.c_str(), FILE_ATTRIBUTE_NORMAL);
            DeleteFileW(item.c_str());
        }
    } while (FindNextFileW(hFind, &fd));
    FindClose(hFind);
}

bool ExecuteCleanupIds(const std::vector<std::string>& ids, std::string& outMessage) {
    wchar_t envBuf[MAX_PATH] = {};
    int cleanedCount = 0;

    for (const std::string& id : ids) {
        if (!IsValidCleanupId(id)) continue;
        ++cleanedCount;
        if (id == "clean-user-temp") {
            if (GetEnvironmentVariableW(L"TEMP", envBuf, MAX_PATH) > 0) {
                DeleteDirectoryContentsRecursive(envBuf);
            }
        } else if (id == "clean-win-temp") {
            if (GetWindowsDirectoryW(envBuf, MAX_PATH) > 0) {
                DeleteDirectoryContentsRecursive(std::wstring(envBuf) + L"\\Temp");
            }
        } else if (id == "clean-prefetch") {
            if (GetWindowsDirectoryW(envBuf, MAX_PATH) > 0) {
                DeleteDirectoryContentsRecursive(std::wstring(envBuf) + L"\\Prefetch");
            }
        } else if (id == "clean-explorer-thumbs") {
            if (ExpandEnvironmentStringsW(L"%LocalAppData%\\Microsoft\\Windows\\Explorer", envBuf, MAX_PATH) > 0) {
                std::wstring search = std::wstring(envBuf) + L"\\thumbcache_*.db";
                WIN32_FIND_DATAW fd = {};
                HANDLE hFind = FindFirstFileW(search.c_str(), &fd);
                if (hFind != INVALID_HANDLE_VALUE) {
                    do {
                        DeleteFileW((std::wstring(envBuf) + L"\\" + fd.cFileName).c_str());
                    } while (FindNextFileW(hFind, &fd));
                    FindClose(hFind);
                }
            }
        } else if (id == "clean-wu-cache") {
            RunSilentProcess(L"net.exe stop wuauserv");
            RunSilentProcess(L"net.exe stop bits");
            if (GetWindowsDirectoryW(envBuf, MAX_PATH) > 0) {
                DeleteDirectoryContentsRecursive(std::wstring(envBuf) + L"\\SoftwareDistribution\\Download");
            }
            RunSilentProcess(L"net.exe start wuauserv");
            RunSilentProcess(L"net.exe start bits");
        } else if (id == "clean-recycle-bin") {
            SHEmptyRecycleBinW(nullptr, nullptr, SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND);
        } else if (id == "clean-dns") {
            RunSilentProcess(L"ipconfig.exe /flushdns");
        } else if (id == "clean-browsers") {
            if (ExpandEnvironmentStringsW(L"%LocalAppData%\\Google\\Chrome\\User Data\\Default\\Cache", envBuf, MAX_PATH) > 0) {
                DeleteDirectoryContentsRecursive(envBuf);
            }
            if (ExpandEnvironmentStringsW(L"%LocalAppData%\\Microsoft\\Edge\\User Data\\Default\\Cache", envBuf, MAX_PATH) > 0) {
                DeleteDirectoryContentsRecursive(envBuf);
            }
        }
    }

    outMessage = "Limpeza concluida (" + std::to_string(cleanedCount) + " areas limpas em segundo plano).";
    return cleanedCount > 0;
}

bool ExecuteSystemRepair(std::string& outMessage) {
    RunSilentProcess(L"sfc.exe /scannow", 180000);
    RunSilentProcess(L"dism.exe /Online /Cleanup-Image /RestoreHealth", 240000);
    const wchar_t* essential[] = { L"PcaSvc", L"PlugPlay", L"DPS", L"wuauserv", L"bits" };
    for (const wchar_t* s : essential) {
        RunSilentProcess(std::wstring(L"sc.exe config ") + s + L" start= auto");
        RunSilentProcess(std::wstring(L"net.exe start ") + s);
    }
    outMessage = "Verificacao SFC/DISM e reativacao de servicos essenciais concluidas.";
    return true;
}

bool ExecuteFiveMAction(const std::string& priority, int affinityMask, bool cleanCache, const std::string& installPathUtf8, std::string& outMessage) {
    if (cleanCache) {
        wchar_t defaultFiveM[MAX_PATH] = {};
        ExpandEnvironmentStringsW(L"%LocalAppData%\\FiveM\\FiveM.app", defaultFiveM, MAX_PATH);
        std::wstring basePath = Utf8ToWide(installPathUtf8);
        if (basePath.empty() || basePath.find(L'%') != std::wstring::npos) {
            basePath = defaultFiveM;
        }
        // Only clean strictly validated FiveM cache subdirectories
        std::wstring lowerPath = basePath;
        for (wchar_t& ch : lowerPath) ch = (wchar_t)std::towlower(ch);
        if (lowerPath.find(L"fivem") != std::wstring::npos && basePath.size() > 8) {
            DeleteDirectoryContentsRecursive(basePath + L"\\data\\cache");
            DeleteDirectoryContentsRecursive(basePath + L"\\data\\server-cache");
            DeleteDirectoryContentsRecursive(basePath + L"\\data\\server-cache-priv");
        }
    }

    DWORD prioFlag = NORMAL_PRIORITY_CLASS;
    if (priority == "Alta") prioFlag = HIGH_PRIORITY_CLASS;
    else if (priority == "Acima do Normal") prioFlag = ABOVE_NORMAL_PRIORITY_CLASS;

    int updatedProcs = 0;
    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snap != INVALID_HANDLE_VALUE) {
        PROCESSENTRY32W pe = {};
        pe.dwSize = sizeof(pe);
        if (Process32FirstW(snap, &pe)) {
            do {
                if (_wcsicmp(pe.szExeFile, L"FiveM.exe") == 0 ||
                    _wcsicmp(pe.szExeFile, L"GTA5.exe") == 0 ||
                    wcsstr(pe.szExeFile, L"FiveM_GTAProcess") != nullptr) {
                    HANDLE hProc = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_INFORMATION, FALSE, pe.th32ProcessID);
                    if (hProc) {
                        SetPriorityClass(hProc, prioFlag);
                        if (affinityMask > 0) {
                            SetProcessAffinityMask(hProc, (DWORD_PTR)affinityMask);
                        }
                        CloseHandle(hProc);
                        ++updatedProcs;
                    }
                }
            } while (Process32NextW(snap, &pe));
        }
        CloseHandle(snap);
    }

    outMessage = updatedProcs > 0
        ? ("Otimizacao FiveM aplicada (" + std::to_string(updatedProcs) + " processo(s) ajustado(s)).")
        : "Cache do FiveM limpo e perfil de prioridade/nucleos salvo.";
    return true;
}

bool ApplyDisplayCalibration(double gamma, int brightness, int contrast) {
    gamma = ClampDouble(gamma, 0.5, 2.0);
    double bOffset = (ClampInt(brightness, 50, 150) - 100) / 100.0;
    double cScale = ClampInt(contrast, 50, 150) / 100.0;

    WORD ramp[3][256] = {};
    for (int i = 0; i < 256; ++i) {
        double norm = i / 255.0;
        double adjusted = std::pow(norm, 1.0 / gamma);
        adjusted = ((adjusted - 0.5) * cScale + 0.5) + bOffset * 0.35;
        adjusted = ClampDouble(adjusted, 0.0, 1.0);
        WORD val = (WORD)std::llround(adjusted * 65535.0);
        ramp[0][i] = val;
        ramp[1][i] = val;
        ramp[2][i] = val;
    }

    HDC screenDc = GetDC(nullptr);
    if (!screenDc) return false;
    BOOL ok = SetDeviceGammaRamp(screenDc, ramp);
    ReleaseDC(nullptr, screenDc);
    return ok != FALSE;
}

bool TaskRequiresAdminElevation(const std::string& type, const std::string& singleId, const std::vector<std::string>& batchIds) {
    if (type == "ram:apply" || type == "ram:restore" || type == "dns:apply" || type == "repair:run" || type == "gpu:apply") {
        return true;
    }
    if (type == "display:apply") {
        return false;
    }
    if (type == "opt:apply" || type == "opt:restore") {
        return singleId != "windows-game-mode" && singleId != "mouse-1to1";
    }
    if (type == "opt:batch") {
        if (batchIds.empty()) return true;
        for (const std::string& id : batchIds) {
            if (id != "windows-game-mode" && id != "mouse-1to1") return true;
        }
        return false;
    }
    if (type == "cleanup:run") {
        for (const std::string& id : batchIds) {
            if (id == "clean-win-temp" || id == "clean-prefetch" || id == "clean-wu-cache") return true;
        }
        return false;
    }
    return false;
}

struct OptimizationResult {
    bool ok = false;
    bool elevated = false;
    bool cancelled = false;
    bool backedUp = true;
    std::string requestId;
    std::string message;
};

OptimizationResult ExecutePayloadDirectly(const std::string& json) {
    OptimizationResult res;
    res.elevated = IsProcessElevated();
    res.requestId = JsonGetString(json, "requestId", "");
    std::string type = JsonGetString(json, "type", "");

    if (type == "opt:apply" || type == "opt:restore") {
        std::string id = JsonGetString(json, "id", "");
        res.ok = ExecuteSingleOptimization(id, type == "opt:apply", res.message);
        return res;
    }

    if (type == "opt:batch") {
        bool apply = !JsonGetBool(json, "restoreAll", false);
        std::vector<std::string> ids = JsonGetStringArray(json, "ids");
        int succeeded = 0;
        for (const std::string& id : ids) {
            std::string stepMsg;
            if (ExecuteSingleOptimization(id, apply, stepMsg)) {
                ++succeeded;
            }
        }
        res.ok = (succeeded > 0 || ids.empty());
        res.message = apply
            ? (std::to_string(succeeded) + " de " + std::to_string(ids.size()) + " otimizacoes aplicadas.")
            : "Otimizacoes restauradas para a configuracao anterior.";
        return res;
    }

    if (type == "ram:apply" || type == "ram:restore") {
        int ramGb = JsonGetInt(json, "ramGb", 16);
        res.ok = ExecuteRamPreset(ramGb, type == "ram:apply", res.message);
        return res;
    }

    if (type == "dns:apply") {
        std::string dnsId = JsonGetString(json, "dnsId", "cloudflare");
        res.ok = ExecuteDnsAction(dnsId, res.message);
        if (!res.ok && res.message.empty()) {
            res.message = "Falha ao alterar DNS do adaptador ativo.";
        }
        return res;
    }

    if (type == "cleanup:run") {
        std::vector<std::string> ids = JsonGetStringArray(json, "ids");
        res.ok = ExecuteCleanupIds(ids, res.message);
        return res;
    }

    if (type == "repair:run") {
        res.ok = ExecuteSystemRepair(res.message);
        return res;
    }

    if (type == "gpu:apply") {
        res.ok = ExecuteSingleOptimization("gpu-auto-vendor", true, res.message);
        return res;
    }

    if (type == "fivem:apply") {
        std::string prio = JsonGetString(json, "priority", "Alta");
        int mask = JsonGetInt(json, "affinityMask", 0);
        bool clean = JsonGetBool(json, "cleanCache", true);
        std::string pathUtf8 = JsonGetString(json, "installPath", "");
        res.ok = ExecuteFiveMAction(prio, mask, clean, pathUtf8, res.message);
        return res;
    }

    if (type == "display:apply") {
        double gamma = JsonGetDouble(json, "gamma", 1.0);
        int brightness = JsonGetInt(json, "brightness", 100);
        int contrast = JsonGetInt(json, "contrast", 100);
        res.ok = ApplyDisplayCalibration(gamma, brightness, contrast);
        res.message = res.ok
            ? "Calibracao de gamma e brilho aplicada no monitor."
            : "Nao foi possivel aplicar a curva de gamma neste monitor.";
        return res;
    }

    res.ok = false;
    res.message = "Acao nativa desconhecida.";
    return res;
}

bool WriteUtf8File(const std::wstring& filePath, const std::string& content) {
    HANDLE h = CreateFileW(filePath.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (h == INVALID_HANDLE_VALUE) return false;
    DWORD written = 0;
    BOOL ok = WriteFile(h, content.data(), (DWORD)content.size(), &written, nullptr);
    CloseHandle(h);
    return ok && written == (DWORD)content.size();
}

std::string ReadUtf8File(const std::wstring& filePath) {
    HANDLE h = CreateFileW(filePath.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (h == INVALID_HANDLE_VALUE) return "";
    DWORD sz = GetFileSize(h, nullptr);
    std::string out;
    if (sz > 0 && sz < 1024 * 1024) {
        out.resize(sz);
        DWORD readBytes = 0;
        ReadFile(h, &out[0], sz, &readBytes, nullptr);
        out.resize(readBytes);
    }
    CloseHandle(h);
    return out;
}

OptimizationResult RunElevatedWorkerForJson(const std::string& json) {
    OptimizationResult res;
    res.requestId = JsonGetString(json, "requestId", "");

    std::wstring tasksDir = GetLocalAppDataSubdir(L"tasks");
    std::wstring stamp = std::to_wstring(GetTickCount64());
    std::wstring inFile = tasksDir + L"\\task-" + stamp + L".json";
    std::wstring outFile = tasksDir + L"\\result-" + stamp + L".json";

    if (!WriteUtf8File(inFile, json)) {
        res.message = "Nao foi possivel preparar tarefa de otimizacao.";
        return res;
    }

    wchar_t selfPath[MAX_PATH] = {};
    GetModuleFileNameW(nullptr, selfPath, MAX_PATH);
    std::wstring params = L"--worker \"" + inFile + L"\" \"" + outFile + L"\"";

    SHELLEXECUTEINFOW sei = {};
    sei.cbSize = sizeof(sei);
    sei.fMask = SEE_MASK_NOCLOSEPROCESS;
    sei.lpVerb = L"runas";
    sei.lpFile = selfPath;
    sei.lpParameters = params.c_str();
    sei.nShow = SW_HIDE;

    if (!ShellExecuteExW(&sei)) {
        DWORD err = GetLastError();
        DeleteFileW(inFile.c_str());
        res.cancelled = (err == ERROR_CANCELLED);
        res.message = res.cancelled
            ? "Permissao de Administrador recusada pelo usuario no Windows."
            : "Nao foi possivel solicitar permissao de Administrador.";
        return res;
    }

    if (sei.hProcess) {
        WaitForSingleObject(sei.hProcess, 300000);
        CloseHandle(sei.hProcess);
    }

    std::string outJson = ReadUtf8File(outFile);
    DeleteFileW(inFile.c_str());
    DeleteFileW(outFile.c_str());

    if (outJson.empty()) {
        res.message = "A tarefa elevada nao retornou resultado.";
        return res;
    }

    res.ok = JsonGetBool(outJson, "ok", false);
    res.elevated = true;
    res.message = JsonGetString(outJson, "message", res.ok ? "Otimizacao aplicada." : "Falha ao aplicar.");
    return res;
}

int RunWorkerCliMode(int argc, LPWSTR* argv) {
    if (argc < 4) return 1;
    std::wstring inFile = argv[2];
    std::wstring outFile = argv[3];
    std::string payload = ReadUtf8File(inFile);
    OptimizationResult r = payload.empty() ? OptimizationResult{} : ExecutePayloadDirectly(payload);
    std::string outJson =
        std::string("{\"ok\":") + (r.ok ? "true" : "false") +
        ",\"elevated\":" + (r.elevated ? "true" : "false") +
        ",\"message\":\"" + EscapeJsonString(r.message) + "\"}";
    WriteUtf8File(outFile, outJson);
    return r.ok ? 0 : 1;
}

CrosshairConfig ParseCrosshairPayload(const std::string& json) {
    CrosshairConfig cfg;
    cfg.enabled = JsonGetBool(json, "enabled", false);
    cfg.style = JsonGetString(json, "style", "cross-dot");
    cfg.colorHex = JsonGetString(json, "color", "#facc15");
    cfg.size = ClampInt(JsonGetInt(json, "size", 14), 2, 40);
    cfg.thickness = ClampInt(JsonGetInt(json, "thickness", 3), 1, 8);
    cfg.gap = ClampInt(JsonGetInt(json, "gap", 6), 0, 20);
    cfg.opacity = ClampInt(JsonGetInt(json, "opacity", 100), 20, 100);
    cfg.outline = JsonGetBool(json, "outline", true);
    cfg.outlineWidth = ClampInt(JsonGetInt(json, "outlineWidth", 1), 1, 3);
    cfg.centerDot = JsonGetBool(json, "centerDot", true);
    cfg.dotSize = ClampInt(JsonGetInt(json, "dotSize", 3), 1, 10);
    cfg.offsetX = ClampInt(JsonGetInt(json, "offsetX", 0), -30, 30);
    cfg.offsetY = ClampInt(JsonGetInt(json, "offsetY", 0), -30, 30);
    cfg.hotkey = JsonGetString(json, "hotkey", "F8");
    return cfg;
}

Gdiplus::Color ParseHexColor(const std::string& hex) {
    std::string clean = hex;
    if (!clean.empty() && clean[0] == '#') clean.erase(0, 1);
    if (clean.size() == 6) {
        unsigned int rgb = 0;
        if (std::sscanf(clean.c_str(), "%x", &rgb) == 1) {
            BYTE r = (BYTE)((rgb >> 16) & 0xFF);
            BYTE g = (BYTE)((rgb >> 8) & 0xFF);
            BYTE b = (BYTE)(rgb & 0xFF);
            return Gdiplus::Color(255, r, g, b);
        }
    }
    return Gdiplus::Color(255, 250, 204, 21);
}

UINT MapVirtualKeyFromName(const std::string& name) {
    std::string upper = name;
    for (char& c : upper) c = (char)std::toupper((unsigned char)c);
    if (upper == "F4") return VK_F4;
    if (upper == "F6") return VK_F6;
    if (upper == "F7") return VK_F7;
    if (upper == "F8") return VK_F8;
    if (upper == "F9") return VK_F9;
    if (upper == "F10") return VK_F10;
    if (upper == "INSERT") return VK_INSERT;
    if (upper == "HOME") return VK_HOME;
    return VK_F8;
}

// Global desktop state (single STA UI thread)
HINSTANCE g_hInstance = nullptr;
HWND g_hwndMain = nullptr;
HWND g_hwndOverlay = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_webView = nullptr;
CrosshairConfig g_crosshair;
std::string g_registeredHotkey;
bool g_hotkeyRegistered = false;
std::wstring g_targetPanelUrl;

void DrawCrosshairBar(
    Gdiplus::Graphics& gr,
    float x,
    float y,
    float w,
    float h,
    const Gdiplus::Color& fg,
    const Gdiplus::Color& outline,
    float ow
) {
    if (ow > 0.0f) {
        Gdiplus::SolidBrush ob(outline);
        gr.FillRectangle(&ob, x - ow, y - ow, w + ow * 2.0f, h + ow * 2.0f);
    }
    Gdiplus::SolidBrush fb(fg);
    gr.FillRectangle(&fb, x, y, w, h);
}

void RenderCrosshairBitmap(Gdiplus::Graphics& gr, const CrosshairConfig& cfg) {
    float cx = OVERLAY_CANVAS_SIZE / 2.0f;
    float cy = OVERLAY_CANVAS_SIZE / 2.0f;
    float size = (float)cfg.size;
    float t = std::max(1.0f, (float)cfg.thickness);
    float halfT = t / 2.0f;
    float gap = (float)cfg.gap;
    float ow = cfg.outline ? (float)cfg.outlineWidth : 0.0f;

    Gdiplus::Color mainColor = ParseHexColor(cfg.colorHex);
    Gdiplus::Color outlineColor(235, 6, 6, 10);

    if (cfg.style == "cross" || cfg.style == "cross-dot") {
        DrawCrosshairBar(gr, cx - halfT, cy - gap - size, t, size, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx - halfT, cy + gap, t, size, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx - gap - size, cy - halfT, size, t, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx + gap, cy - halfT, size, t, mainColor, outlineColor, ow);
    } else if (cfg.style == "x") {
        float d1 = gap * 0.72f;
        float d2 = (gap + size) * 0.72f;
        if (ow > 0.0f) {
            Gdiplus::Pen op(outlineColor, t + ow * 2.0f);
            gr.DrawLine(&op, cx - d2, cy - d2, cx - d1, cy - d1);
            gr.DrawLine(&op, cx + d1, cy - d1, cx + d2, cy - d2);
            gr.DrawLine(&op, cx - d2, cy + d2, cx - d1, cy + d1);
            gr.DrawLine(&op, cx + d1, cy + d1, cx + d2, cy + d2);
        }
        Gdiplus::Pen p(mainColor, t);
        gr.DrawLine(&p, cx - d2, cy - d2, cx - d1, cy - d1);
        gr.DrawLine(&p, cx + d1, cy - d1, cx + d2, cy - d2);
        gr.DrawLine(&p, cx - d2, cy + d2, cx - d1, cy + d1);
        gr.DrawLine(&p, cx + d1, cy + d1, cx + d2, cy + d2);
    } else if (cfg.style == "circle-dot") {
        float radius = std::max(4.0f, size);
        if (ow > 0.0f) {
            Gdiplus::Pen op(outlineColor, t + ow * 2.0f);
            gr.DrawEllipse(&op, cx - radius, cy - radius, radius * 2.0f, radius * 2.0f);
        }
        Gdiplus::Pen p(mainColor, t);
        gr.DrawEllipse(&p, cx - radius, cy - radius, radius * 2.0f, radius * 2.0f);
    } else if (cfg.style == "brackets") {
        float span = gap + size;
        float arm = std::max(4.0f, size * 0.58f);
        DrawCrosshairBar(gr, cx - span, cy - span, arm, t, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx - span, cy - span, t, arm, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx + span - arm, cy - span, arm, t, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx + span - t, cy - span, t, arm, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx - span, cy + span - t, arm, t, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx - span, cy + span - arm, t, arm, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx + span - arm, cy + span - t, arm, t, mainColor, outlineColor, ow);
        DrawCrosshairBar(gr, cx + span - t, cy + span - arm, t, arm, mainColor, outlineColor, ow);
    }

    if (cfg.style == "dot" || cfg.style == "cross-dot" || cfg.style == "circle-dot" || cfg.centerDot) {
        float ds = std::max(2.0f, cfg.style == "dot" ? std::max((float)cfg.dotSize, t + 1.5f) : (float)cfg.dotSize);
        if (ow > 0.0f) {
            Gdiplus::SolidBrush ob(outlineColor);
            gr.FillEllipse(&ob, cx - ds / 2.0f - ow, cy - ds / 2.0f - ow, ds + ow * 2.0f, ds + ow * 2.0f);
        }
        Gdiplus::SolidBrush b(mainColor);
        gr.FillEllipse(&b, cx - ds / 2.0f, cy - ds / 2.0f, ds, ds);
    }
}

void RegisterCrosshairHotkey(const std::string& hotkeyName) {
    if (!g_hwndOverlay || !IsWindow(g_hwndOverlay)) return;
    if (g_hotkeyRegistered) {
        UnregisterHotKey(g_hwndOverlay, HOTKEY_ID_TOGGLE);
        g_hotkeyRegistered = false;
    }
    std::string target = hotkeyName.empty() ? "F8" : hotkeyName;
    UINT vk = MapVirtualKeyFromName(target);
    g_hotkeyRegistered = (RegisterHotKey(g_hwndOverlay, HOTKEY_ID_TOGGLE, 0, vk) != FALSE);
    g_registeredHotkey = target;
}

void ApplyOverlayVisibilityAndRender() {
    if (!g_hwndOverlay || !IsWindow(g_hwndOverlay)) return;

    if (!g_crosshair.enabled) {
        KillTimer(g_hwndOverlay, TIMER_TOPMOST_ID);
        ShowWindow(g_hwndOverlay, SW_HIDE);
        return;
    }

    int sw = GetSystemMetrics(SM_CXSCREEN);
    int sh = GetSystemMetrics(SM_CYSCREEN);
    int targetX = (sw - OVERLAY_CANVAS_SIZE) / 2 + g_crosshair.offsetX;
    int targetY = (sh - OVERLAY_CANVAS_SIZE) / 2 + g_crosshair.offsetY;

    Gdiplus::Bitmap bmp(OVERLAY_CANVAS_SIZE, OVERLAY_CANVAS_SIZE, PixelFormat32bppPARGB);
    {
        Gdiplus::Graphics gr(&bmp);
        gr.Clear(Gdiplus::Color(0, 0, 0, 0));
        gr.SetSmoothingMode(Gdiplus::SmoothingModeAntiAlias);
        gr.SetPixelOffsetMode(Gdiplus::PixelOffsetModeHighQuality);
        RenderCrosshairBitmap(gr, g_crosshair);
    }

    HBITMAP hBitmap = nullptr;
    if (bmp.GetHBITMAP(Gdiplus::Color(0, 0, 0, 0), &hBitmap) == Gdiplus::Ok && hBitmap) {
        HDC screenDc = GetDC(nullptr);
        HDC memDc = CreateCompatibleDC(screenDc);
        HGDIOBJ oldBmp = SelectObject(memDc, hBitmap);

        SIZE sz = { OVERLAY_CANVAS_SIZE, OVERLAY_CANVAS_SIZE };
        POINT srcPt = { 0, 0 };
        POINT dstPt = { targetX, targetY };
        BYTE alphaByte = (BYTE)ClampInt((int)std::llround((g_crosshair.opacity / 100.0) * 255.0), 30, 255);

        BLENDFUNCTION blend = {};
        blend.BlendOp = AC_SRC_OVER;
        blend.BlendFlags = 0;
        blend.SourceConstantAlpha = alphaByte;
        blend.AlphaFormat = AC_SRC_ALPHA;

        ShowWindow(g_hwndOverlay, SW_SHOWNOACTIVATE);
        UpdateLayeredWindow(g_hwndOverlay, screenDc, &dstPt, &sz, memDc, &srcPt, 0, &blend, ULW_ALPHA);

        SelectObject(memDc, oldBmp);
        DeleteObject(hBitmap);
        DeleteDC(memDc);
        ReleaseDC(nullptr, screenDc);
    }

    SetWindowPos(
        g_hwndOverlay,
        HWND_TOPMOST,
        targetX,
        targetY,
        OVERLAY_CANVAS_SIZE,
        OVERLAY_CANVAS_SIZE,
        SWP_NOACTIVATE | SWP_SHOWWINDOW
    );
    SetTimer(g_hwndOverlay, TIMER_TOPMOST_ID, 250, nullptr);
}

void CloseOverlayCompletely() {
    g_crosshair.enabled = false;
    if (g_hwndOverlay && IsWindow(g_hwndOverlay)) {
        KillTimer(g_hwndOverlay, TIMER_TOPMOST_ID);
        ShowWindow(g_hwndOverlay, SW_HIDE);
    }
}

void NotifyWebViewHotkeyToggled(bool enabled) {
    if (!g_webView) return;
    std::wstring msg = enabled
        ? L"{\"type\":\"crosshair:hotkeyToggled\",\"enabled\":true}"
        : L"{\"type\":\"crosshair:hotkeyToggled\",\"enabled\":false}";
    g_webView->PostWebMessageAsJson(msg.c_str());
}

void PostOptimizationResultToWebView(const OptimizationResult& r) {
    if (!g_webView) return;
    std::string json =
        std::string("{\"type\":\"opt:result\"") +
        ",\"requestId\":\"" + EscapeJsonString(r.requestId) + "\"" +
        ",\"ok\":" + (r.ok ? "true" : "false") +
        ",\"elevated\":" + (r.elevated ? "true" : "false") +
        ",\"cancelled\":" + (r.cancelled ? "true" : "false") +
        ",\"backedUp\":" + (r.backedUp ? "true" : "false") +
        ",\"message\":\"" + EscapeJsonString(r.message) + "\"}";
    std::wstring w = Utf8ToWide(json);
    g_webView->PostWebMessageAsJson(w.c_str());
}

struct AsyncTaskParam {
    std::string payload;
    bool needsAdmin;
};

DWORD WINAPI OptimizationWorkerThreadProc(LPVOID lpParam) {
    auto* param = static_cast<AsyncTaskParam*>(lpParam);
    auto* result = new OptimizationResult();
    if (param->needsAdmin && !IsProcessElevated()) {
        *result = RunElevatedWorkerForJson(param->payload);
    } else {
        *result = ExecutePayloadDirectly(param->payload);
    }
    delete param;
    if (g_hwndMain && IsWindow(g_hwndMain)) {
        PostMessageW(g_hwndMain, WM_SAPEKAS_TASK_DONE, 0, reinterpret_cast<LPARAM>(result));
    } else {
        delete result;
    }
    return 0;
}

LRESULT CALLBACK OverlayWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_NCHITTEST:
            return HTTRANSPARENT;
        case WM_ERASEBKGND:
            return 1;
        case WM_TIMER:
            if (wParam == TIMER_TOPMOST_ID && g_crosshair.enabled) {
                SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            }
            return 0;
        case WM_DISPLAYCHANGE:
            if (g_crosshair.enabled) {
                ApplyOverlayVisibilityAndRender();
            }
            return 0;
        case WM_HOTKEY:
            if ((int)wParam == HOTKEY_ID_TOGGLE) {
                g_crosshair.enabled = !g_crosshair.enabled;
                ApplyOverlayVisibilityAndRender();
                NotifyWebViewHotkeyToggled(g_crosshair.enabled);
            }
            return 0;
        case WM_DESTROY:
            KillTimer(hwnd, TIMER_TOPMOST_ID);
            if (g_hotkeyRegistered) {
                UnregisterHotKey(hwnd, HOTKEY_ID_TOGGLE);
                g_hotkeyRegistered = false;
            }
            return 0;
    }
    return DefWindowProcW(hwnd, msg, wParam, lParam);
}

// Lightweight COM handler template for WebView2 callbacks
template <typename TInterface, typename TLambda>
class WebView2Callback : public TInterface {
public:
    explicit WebView2Callback(const IID& iid, TLambda&& fn)
        : m_iid(iid), m_fn(std::forward<TLambda>(fn)), m_ref(1) {}

    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (IsEqualIID(riid, IID_IUnknown) || IsEqualIID(riid, m_iid)) {
            *ppv = static_cast<TInterface*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }

    ULONG STDMETHODCALLTYPE AddRef() override {
        return (ULONG)++m_ref;
    }

    ULONG STDMETHODCALLTYPE Release() override {
        ULONG r = (ULONG)--m_ref;
        if (r == 0) delete this;
        return r;
    }

protected:
    virtual ~WebView2Callback() = default;
    IID m_iid;
    TLambda m_fn;
    std::atomic<long> m_ref;
};

template <typename TInterface, typename TArg1, typename TArg2, typename TLambda>
class TwoArgCallback : public WebView2Callback<TInterface, TLambda> {
public:
    using WebView2Callback<TInterface, TLambda>::WebView2Callback;
    HRESULT STDMETHODCALLTYPE Invoke(TArg1 arg1, TArg2 arg2) override {
        return this->m_fn(arg1, arg2);
    }
};

void ResizeWebViewToClient() {
    if (!g_controller || !g_hwndMain) return;
    RECT rc = {};
    GetClientRect(g_hwndMain, &rc);
    g_controller->put_Bounds(rc);
}

void HandleWebMessageJson(const std::string& rawJson) {
    std::string type = JsonGetString(rawJson, "type", "");
    if (type == "crosshair:sync") {
        std::string prevHotkey = g_registeredHotkey;
        g_crosshair = ParseCrosshairPayload(rawJson);
        if (g_crosshair.hotkey != prevHotkey) {
            RegisterCrosshairHotkey(g_crosshair.hotkey);
        }
        ApplyOverlayVisibilityAndRender();
        return;
    }
    if (type == "crosshair:close") {
        CloseOverlayCompletely();
        return;
    }
    if (type == "window:minimize" && g_hwndMain) {
        ShowWindow(g_hwndMain, SW_MINIMIZE);
        return;
    }
    if (type == "window:maximize" && g_hwndMain) {
        WINDOWPLACEMENT wp = {};
        wp.length = sizeof(wp);
        GetWindowPlacement(g_hwndMain, &wp);
        ShowWindow(g_hwndMain, wp.showCmd == SW_MAXIMIZE ? SW_RESTORE : SW_MAXIMIZE);
        return;
    }
    if (type == "window:close" && g_hwndMain) {
        PostMessageW(g_hwndMain, WM_CLOSE, 0, 0);
        return;
    }

    if (type == "opt:apply" || type == "opt:restore" || type == "opt:batch" ||
        type == "ram:apply" || type == "ram:restore" || type == "dns:apply" ||
        type == "cleanup:run" || type == "repair:run" || type == "gpu:apply" ||
        type == "fivem:apply" || type == "display:apply") {
        std::string singleId = JsonGetString(rawJson, "id", "");
        std::vector<std::string> ids = JsonGetStringArray(rawJson, "ids");
        auto* param = new AsyncTaskParam();
        param->payload = rawJson;
        param->needsAdmin = TaskRequiresAdminElevation(type, singleId, ids);
        HANDLE hThread = CreateThread(nullptr, 0, OptimizationWorkerThreadProc, param, 0, nullptr);
        if (hThread) {
            CloseHandle(hThread);
        } else {
            delete param;
            OptimizationResult err;
            err.requestId = JsonGetString(rawJson, "requestId", "");
            err.ok = false;
            err.message = "Falha ao iniciar execucao em segundo plano.";
            PostOptimizationResultToWebView(err);
        }
    }
}

void EnableDarkTitleBar(HWND hwnd) {
    HMODULE dwm = LoadLibraryW(L"dwmapi.dll");
    if (!dwm) return;
    typedef HRESULT(WINAPI* PfnDwmSetWindowAttribute)(HWND, DWORD, LPCVOID, DWORD);
    auto fn = (PfnDwmSetWindowAttribute)GetProcAddress(dwm, "DwmSetWindowAttribute");
    if (fn) {
        BOOL dark = TRUE;
        if (FAILED(fn(hwnd, 20 /* DWMWA_USE_IMMUTABLE_DARK_MODE */, &dark, sizeof(dark)))) {
            fn(hwnd, 19, &dark, sizeof(dark));
        }
    }
    FreeLibrary(dwm);
}

bool ExtractEmbeddedWebView2Loader(std::wstring& outDllPath) {
    HRSRC res = FindResourceW(g_hInstance, MAKEINTRESOURCEW(IDR_WEBVIEW2_LOADER), RT_RCDATA);
    if (!res) return false;
    DWORD size = SizeofResource(g_hInstance, res);
    HGLOBAL loaded = LoadResource(g_hInstance, res);
    if (!loaded || size == 0) return false;
    const void* ptr = LockResource(loaded);
    if (!ptr) return false;

    std::wstring binDir = GetLocalAppDataSubdir(L"bin");
    outDllPath = binDir + L"\\WebView2Loader.dll";

    WIN32_FILE_ATTRIBUTE_DATA attrs = {};
    if (GetFileAttributesExW(outDllPath.c_str(), GetFileExInfoStandard, &attrs) &&
        attrs.nFileSizeLow == size) {
        return true;
    }

    HANDLE hFile = CreateFileW(outDllPath.c_str(), GENERIC_WRITE, FILE_SHARE_READ, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (hFile == INVALID_HANDLE_VALUE) {
        return false;
    }
    DWORD written = 0;
    BOOL ok = WriteFile(hFile, ptr, size, &written, nullptr);
    CloseHandle(hFile);
    return ok && written == size;
}

void ShowWebView2MissingPrompt() {
    int choice = MessageBoxW(
        g_hwndMain,
        L"O componente Microsoft Edge WebView2 Runtime nao foi encontrado neste Windows.\n\n"
        L"Deseja baixar o instalador oficial da Microsoft agora?",
        L"SapekasOptimizer",
        MB_YESNO | MB_ICONINFORMATION
    );
    if (choice == IDYES) {
        ShellExecuteW(nullptr, L"open", L"https://go.microsoft.com/fwlink/p/?LinkId=2124703", nullptr, nullptr, SW_SHOWNORMAL);
    }
}

void InitializeWebView2() {
    std::wstring loaderPath;
    HMODULE hLoader = nullptr;
    if (ExtractEmbeddedWebView2Loader(loaderPath)) {
        hLoader = LoadLibraryW(loaderPath.c_str());
    }
    if (!hLoader) {
        hLoader = LoadLibraryW(L"WebView2Loader.dll");
    }
    if (!hLoader) {
        MessageBoxW(
            g_hwndMain,
            L"Nao foi possivel carregar WebView2Loader.dll para abrir a janela do SapekasOptimizer.",
            L"SapekasOptimizer",
            MB_OK | MB_ICONERROR
        );
        PostQuitMessage(1);
        return;
    }

    typedef HRESULT(STDAPICALLTYPE* PfnCreateEnvWithOptions)(
        PCWSTR, PCWSTR, ICoreWebView2EnvironmentOptions*, ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler*);
    auto pCreateEnv = (PfnCreateEnvWithOptions)GetProcAddress(hLoader, "CreateCoreWebView2EnvironmentWithOptions");
    if (!pCreateEnv) {
        MessageBoxW(g_hwndMain, L"Versao incompativel do WebView2Loader.dll.", L"SapekasOptimizer", MB_OK | MB_ICONERROR);
        PostQuitMessage(1);
        return;
    }

    std::wstring userDataDir = GetLocalAppDataSubdir(L"WebView2Data");

    auto* envHandler = new TwoArgCallback<
        ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler,
        HRESULT,
        ICoreWebView2Environment*,
        std::function<HRESULT(HRESULT, ICoreWebView2Environment*)>>(
        IID_ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler,
        [](HRESULT result, ICoreWebView2Environment* env) -> HRESULT {
            if (FAILED(result) || !env) {
                ShowWebView2MissingPrompt();
                PostQuitMessage(1);
                return S_OK;
            }

            auto* ctrlHandler = new TwoArgCallback<
                ICoreWebView2CreateCoreWebView2ControllerCompletedHandler,
                HRESULT,
                ICoreWebView2Controller*,
                std::function<HRESULT(HRESULT, ICoreWebView2Controller*)>>(
                IID_ICoreWebView2CreateCoreWebView2ControllerCompletedHandler,
                [](HRESULT cResult, ICoreWebView2Controller* controller) -> HRESULT {
                    if (FAILED(cResult) || !controller) {
                        ShowWebView2MissingPrompt();
                        PostQuitMessage(1);
                        return S_OK;
                    }

                    g_controller = controller;
                    g_controller->AddRef();

                    ICoreWebView2Controller2* ctrl2 = nullptr;
                    if (SUCCEEDED(g_controller->QueryInterface(IID_ICoreWebView2Controller2, (void**)&ctrl2)) && ctrl2) {
                        COREWEBVIEW2_COLOR bg = { 255, 14, 7, 24 };
                        ctrl2->put_DefaultBackgroundColor(bg);
                        ctrl2->Release();
                    }

                    if (SUCCEEDED(g_controller->get_CoreWebView2(&g_webView)) && g_webView) {
                        ICoreWebView2Settings* settings = nullptr;
                        if (SUCCEEDED(g_webView->get_Settings(&settings)) && settings) {
                            settings->put_AreDefaultContextMenusEnabled(FALSE);
                            settings->put_IsStatusBarEnabled(FALSE);
                            settings->put_AreDevToolsEnabled(FALSE);
                            settings->put_IsBuiltInErrorPageEnabled(FALSE);
                            ICoreWebView2Settings3* settings3 = nullptr;
                            if (SUCCEEDED(settings->QueryInterface(IID_ICoreWebView2Settings3, (void**)&settings3)) && settings3) {
                                settings3->put_AreBrowserAcceleratorKeysEnabled(FALSE);
                                settings3->Release();
                            }
                            settings->Release();
                        }

                        // Expose native desktop optimization & crosshair capabilities to UI
                        g_webView->AddScriptToExecuteOnDocumentCreated(
                            L"window.__SAPEKAS_DESKTOP__ = { isDesktop: true, platform: 'windows-webview2', nativeCrosshair: true, nativeOptimizer: true, offlinePack: true, onlineAuthProxy: true, version: '2.2.0' };",
                            nullptr
                        );

                        EventRegistrationToken tok = {};

                        auto* msgHandler = new TwoArgCallback<
                            ICoreWebView2WebMessageReceivedEventHandler,
                            ICoreWebView2*,
                            ICoreWebView2WebMessageReceivedEventArgs*,
                            std::function<HRESULT(ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs*)>>(
                            IID_ICoreWebView2WebMessageReceivedEventHandler,
                            [](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
                                LPWSTR rawW = nullptr;
                                if (args && SUCCEEDED(args->TryGetWebMessageAsString(&rawW)) && rawW) {
                                    std::string json = WideToUtf8(rawW);
                                    CoTaskMemFree(rawW);
                                    HandleWebMessageJson(json);
                                }
                                return S_OK;
                            }
                        );
                        g_webView->add_WebMessageReceived(msgHandler, &tok);
                        msgHandler->Release();

                        auto* navHandler = new TwoArgCallback<
                            ICoreWebView2NavigationStartingEventHandler,
                            ICoreWebView2*,
                            ICoreWebView2NavigationStartingEventArgs*,
                            std::function<HRESULT(ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs*)>>(
                            IID_ICoreWebView2NavigationStartingEventHandler,
                            [](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT {
                                if (!args) return S_OK;
                                LPWSTR uriW = nullptr;
                                if (SUCCEEDED(args->get_Uri(&uriW)) && uriW) {
                                    std::wstring uri(uriW);
                                    CoTaskMemFree(uriW);
                                    bool allowed = !g_targetPanelUrl.empty() && uri.rfind(g_targetPanelUrl, 0) == 0;
                                    if (!allowed) {
                                        args->put_Cancel(TRUE);
                                    }
                                }
                                return S_OK;
                            }
                        );
                        g_webView->add_NavigationStarting(navHandler, &tok);
                        navHandler->Release();

                        auto* newWinHandler = new TwoArgCallback<
                            ICoreWebView2NewWindowRequestedEventHandler,
                            ICoreWebView2*,
                            ICoreWebView2NewWindowRequestedEventArgs*,
                            std::function<HRESULT(ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs*)>>(
                            IID_ICoreWebView2NewWindowRequestedEventHandler,
                            [](ICoreWebView2* sender, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT {
                                if (!args) return S_OK;
                                args->put_Handled(TRUE);
                                LPWSTR uriW = nullptr;
                                if (SUCCEEDED(args->get_Uri(&uriW)) && uriW) {
                                    std::wstring uri(uriW);
                                    CoTaskMemFree(uriW);
                                    if (sender && uri.rfind(g_targetPanelUrl, 0) == 0) {
                                        sender->Navigate(uri.c_str());
                                    }
                                }
                                return S_OK;
                            }
                        );
                        g_webView->add_NewWindowRequested(newWinHandler, &tok);
                        newWinHandler->Release();

                        ResizeWebViewToClient();
                        g_controller->put_IsVisible(TRUE);
                        g_webView->Navigate(g_targetPanelUrl.c_str());
                    }
                    return S_OK;
                }
            );

            HRESULT hrCtrl = env->CreateCoreWebView2Controller(g_hwndMain, ctrlHandler);
            ctrlHandler->Release();
            if (FAILED(hrCtrl)) {
                ShowWebView2MissingPrompt();
                PostQuitMessage(1);
            }
            return S_OK;
        }
    );

    HRESULT hr = pCreateEnv(nullptr, userDataDir.c_str(), nullptr, envHandler);
    envHandler->Release();
    if (FAILED(hr)) {
        ShowWebView2MissingPrompt();
        PostQuitMessage(1);
    }
}

LRESULT CALLBACK MainWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_CREATE:
            EnableDarkTitleBar(hwnd);
            return 0;
        case WM_SIZE:
            ResizeWebViewToClient();
            return 0;
        case WM_GETMINMAXINFO: {
            auto* mmi = reinterpret_cast<MINMAXINFO*>(lParam);
            if (mmi) {
                mmi->ptMinTrackSize.x = 1024;
                mmi->ptMinTrackSize.y = 680;
            }
            return 0;
        }
        case WM_SAPEKAS_TASK_DONE: {
            auto* result = reinterpret_cast<OptimizationResult*>(lParam);
            if (result) {
                PostOptimizationResultToWebView(*result);
                delete result;
            }
            return 0;
        }
        case WM_CLOSE:
            CloseOverlayCompletely();
            if (g_controller) {
                g_controller->Close();
                g_controller->Release();
                g_controller = nullptr;
            }
            if (g_webView) {
                g_webView->Release();
                g_webView = nullptr;
            }
            DestroyWindow(hwnd);
            return 0;
        case WM_DESTROY:
            CloseOverlayCompletely();
            if (g_hwndOverlay && IsWindow(g_hwndOverlay)) {
                DestroyWindow(g_hwndOverlay);
                g_hwndOverlay = nullptr;
            }
            PostQuitMessage(0);
            return 0;
    }
    return DefWindowProcW(hwnd, msg, wParam, lParam);
}

} // namespace

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE, PWSTR, int nCmdShow) {
    g_hInstance = hInstance;

    // Handle silent elevated worker invocation (--worker <inJson> <outJson>)
    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    if (argv && argc >= 4 && std::wcscmp(argv[1], L"--worker") == 0) {
        int rc = RunWorkerCliMode(argc, argv);
        LocalFree(argv);
        return rc;
    }
    if (argv) LocalFree(argv);

    HANDLE singleMutex = CreateMutexW(nullptr, TRUE, L"Local\\SapekasOptimizerNative_v2");
    if (singleMutex && GetLastError() == ERROR_ALREADY_EXISTS) {
        HWND existing = FindWindowW(kMainWindowClass, nullptr);
        if (existing) {
            ShowWindow(existing, SW_RESTORE);
            SetForegroundWindow(existing);
        }
        CloseHandle(singleMutex);
        return 0;
    }

    CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);

    Gdiplus::GdiplusStartupInput gdiInput;
    ULONG_PTR gdiToken = 0;
    Gdiplus::GdiplusStartup(&gdiToken, &gdiInput, nullptr);

    sapekas_local::SetRemoteBackendUrl(ReadEmbeddedPanelUrl());

    if (!sapekas_local::StartLocalLoopbackServer(hInstance, g_targetPanelUrl)) {
        if (gdiToken) Gdiplus::GdiplusShutdown(gdiToken);
        CoUninitialize();
        if (singleMutex) CloseHandle(singleMutex);
        MessageBoxW(
            nullptr,
            L"Nao foi possivel inicializar os recursos internos do SapekasOptimizer.",
            L"SapekasOptimizer",
            MB_OK | MB_ICONERROR
        );
        return 1;
    }

    HICON hBigIcon = (HICON)LoadImageW(hInstance, MAKEINTRESOURCEW(IDI_APP_ICON), IMAGE_ICON, 64, 64, LR_SHARED);
    HICON hSmallIcon = (HICON)LoadImageW(hInstance, MAKEINTRESOURCEW(IDI_APP_ICON), IMAGE_ICON, 16, 16, LR_SHARED);
    HBRUSH darkBrush = CreateSolidBrush(RGB(14, 7, 24));

    WNDCLASSEXW mainWc = {};
    mainWc.cbSize = sizeof(mainWc);
    mainWc.style = CS_HREDRAW | CS_VREDRAW;
    mainWc.lpfnWndProc = MainWndProc;
    mainWc.hInstance = hInstance;
    mainWc.hIcon = hBigIcon;
    mainWc.hIconSm = hSmallIcon;
    mainWc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    mainWc.hbrBackground = darkBrush;
    mainWc.lpszClassName = kMainWindowClass;
    RegisterClassExW(&mainWc);

    WNDCLASSEXW overlayWc = {};
    overlayWc.cbSize = sizeof(overlayWc);
    overlayWc.style = CS_HREDRAW | CS_VREDRAW;
    overlayWc.lpfnWndProc = OverlayWndProc;
    overlayWc.hInstance = hInstance;
    overlayWc.lpszClassName = kOverlayWindowClass;
    RegisterClassExW(&overlayWc);

    RECT workArea = {};
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &workArea, 0);
    int areaW = workArea.right - workArea.left;
    int areaH = workArea.bottom - workArea.top;
    int winW = std::min(1340, std::max(1024, areaW - 40));
    int winH = std::min(840, std::max(680, areaH - 40));
    int posX = workArea.left + (areaW - winW) / 2;
    int posY = workArea.top + (areaH - winH) / 2;

    g_hwndMain = CreateWindowExW(
        0,
        kMainWindowClass,
        kMainWindowTitle,
        WS_OVERLAPPEDWINDOW,
        posX,
        posY,
        winW,
        winH,
        nullptr,
        nullptr,
        hInstance,
        nullptr
    );

    if (!g_hwndMain) {
        if (gdiToken) Gdiplus::GdiplusShutdown(gdiToken);
        CoUninitialize();
        if (singleMutex) CloseHandle(singleMutex);
        return 1;
    }

    g_hwndOverlay = CreateWindowExW(
        SAPEKAS_EX_OVERLAY,
        kOverlayWindowClass,
        L"Sapekas Mira Fixa",
        WS_POPUP,
        0,
        0,
        OVERLAY_CANVAS_SIZE,
        OVERLAY_CANVAS_SIZE,
        nullptr,
        nullptr,
        hInstance,
        nullptr
    );
    RegisterCrosshairHotkey("F8");

    ShowWindow(g_hwndMain, nCmdShow ? nCmdShow : SW_SHOWNORMAL);
    UpdateWindow(g_hwndMain);

    InitializeWebView2();

    MSG msg = {};
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    sapekas_local::StopLocalLoopbackServer();
    if (gdiToken) Gdiplus::GdiplusShutdown(gdiToken);
    DeleteObject(darkBrush);
    CoUninitialize();
    if (singleMutex) CloseHandle(singleMutex);
    return (int)msg.wParam;
}
