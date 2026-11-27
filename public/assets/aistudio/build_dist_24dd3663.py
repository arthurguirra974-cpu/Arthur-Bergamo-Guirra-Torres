import os
import subprocess
import shutil
import zipfile

base_dir = os.path.dirname(os.path.abspath(__file__))
src_dir = os.path.join(base_dir, "src")
dist_dir = os.path.join(base_dir, "dist")
package_dir = os.path.join(dist_dir, "package")

print("=== 1. Compilando projetos C# (.NET) ===")
projects = [
    os.path.join(src_dir, "LamionApp", "Lamion.csproj"),
    os.path.join(src_dir, "FrameFpsBridge", "FrameFpsBridge.csproj"),
    os.path.join(src_dir, "LamionDisplaySetup", "LamionDisplaySetup.csproj"),
    os.path.join(src_dir, "LamionDiscordStore", "LamionDiscordStore.csproj")
]

# Compilação direta com Roslyn (dispensa .NET SDK no MSBuild).
csc = r"C:\Program Files\Microsoft Visual Studio\2022\Community\MSBuild\Current\Bin\Roslyn\csc.exe"
for proj in projects:
    name = os.path.basename(os.path.dirname(proj))
    output_name = {"LamionApp":"Lamion", "FrameFpsBridge":"FrameFpsBridge", "LamionDisplaySetup":"LamionDisplaySetup", "LamionDiscordStore":"LamionDiscordStore"}[name]
    framework = "net48" if name in ("LamionApp", "FrameFpsBridge") else "net40"
    out = os.path.join(os.path.dirname(proj), "bin", "Release", framework, output_name + ".exe")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    source_files = []
    for root, dirs, files in os.walk(os.path.dirname(proj)):
        dirs[:] = [d for d in dirs if d not in ("bin", "obj")]
        source_files.extend(os.path.join(root, f) for f in files if f.endswith(".cs"))
    args = [csc, "/nologo", "/langversion:preview", "/platform:x64",
            "/target:" + ("exe" if name in ("FrameFpsBridge", "LamionDiscordStore") else "winexe"),
            "/out:" + out, "/r:System.Core.dll", "/r:System.Web.Extensions.dll",
            "/r:System.Security.dll", "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll",
            "/r:System.Management.dll"]
    if name == "LamionApp":
        args += ["/win32icon:" + os.path.join(os.path.dirname(proj), "app.ico")]
        args += ["/r:" + os.path.join(base_dir,"lib",f) for f in ("Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll")]
    if name == "LamionDisplaySetup":
        args += ["/win32manifest:" + os.path.join(os.path.dirname(proj), "app.manifest")]
    print("Compilando", output_name, "...")
    result = subprocess.run(args + source_files, capture_output=True, text=True)
    if result.returncode:
        print(result.stdout[-8000:], result.stderr[-4000:])
        raise RuntimeError("Falha na compilação de " + output_name)

print("Todos os projetos C# foram compilados com sucesso!")

print("\n=== 2. Montando estrutura de distribuição ===")
if os.path.exists(package_dir):
    shutil.rmtree(package_dir)
os.makedirs(package_dir, exist_ok=True)

# Copy compiled binaries
app_bin = os.path.join(src_dir, "LamionApp", "bin", "Release", "net48", "Lamion.exe")
shutil.copy2(app_bin, os.path.join(package_dir, "Lamion.exe"))

fps_bin = os.path.join(src_dir, "FrameFpsBridge", "bin", "Release", "net48", "FrameFpsBridge.exe")
shutil.copy2(fps_bin, os.path.join(package_dir, "FrameFpsBridge.exe"))

tools_dir = os.path.join(package_dir, "tools")
os.makedirs(tools_dir, exist_ok=True)

disp_bin = os.path.join(src_dir, "LamionDisplaySetup", "bin", "Release", "net40", "LamionDisplaySetup.exe")
shutil.copy2(disp_bin, os.path.join(tools_dir, "LamionDisplaySetup.exe"))

disc_bin = os.path.join(src_dir, "LamionDiscordStore", "bin", "Release", "net40", "LamionDiscordStore.exe")
shutil.copy2(disc_bin, os.path.join(tools_dir, "LamionDiscordStore.exe"))

# Copy CRU
cru_src = os.path.join(base_dir, "tools", "cru")
cru_dst = os.path.join(tools_dir, "cru")
shutil.copytree(cru_src, cru_dst, dirs_exist_ok=True)

# Copy Web & Runtime
shutil.copytree(os.path.join(base_dir, "web", "validacao-login"), os.path.join(package_dir, "validacao-login"), dirs_exist_ok=True)
shutil.copytree(os.path.join(base_dir, "web", "runtime"), os.path.join(package_dir, "runtime"), dirs_exist_ok=True)

# Copy Lib DLLs
for lib in os.listdir(os.path.join(base_dir, "lib")):
    shutil.copy2(os.path.join(base_dir, "lib", lib), os.path.join(package_dir, lib))

print("Estrutura de arquivos montada em dist/package!")

print("\n=== 3. Empacotando e gerando o Executável Único (Single EXE) ===")
zip_path = os.path.join(dist_dir, "package.zip")
with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for root, dirs, files in os.walk(package_dir):
        for f in files:
            p = os.path.join(root, f)
            arcname = os.path.relpath(p, package_dir)
            z.write(p, arcname)

print("ZIP gerado com sucesso:", os.path.getsize(zip_path), "bytes")

# Launcher C# source
launcher_cs = os.path.join(dist_dir, "SingleFileRunner.cs")
launcher_code = '''using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;

namespace Lamion
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            try
            {
                string appData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                string targetDir = Path.Combine(appData, "Lamion_VIP");
                string exePath = Path.Combine(targetDir, "Lamion.exe");
                string versionMarker = Path.Combine(targetDir, "v_ty_no_login_overlay_5.txt");

                bool forceExtract = args != null && Array.Exists(args, a => a.Equals("--reset", StringComparison.OrdinalIgnoreCase) || a.Equals("--reinstall", StringComparison.OrdinalIgnoreCase));

                if (!File.Exists(exePath) || !File.Exists(versionMarker) || forceExtract)
                {
                    Directory.CreateDirectory(targetDir);
                    using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("package.zip"))
                    {
                        if (stream == null)
                        {
                            MessageBox.Show("Arquivo de dados interno não encontrado.", "Lâmion VIP", MessageBoxButtons.OK, MessageBoxIcon.Error);
                            return;
                        }

                        using (ZipArchive archive = new ZipArchive(stream))
                        {
                            foreach (ZipArchiveEntry entry in archive.Entries)
                            {
                                string fullPath = Path.Combine(targetDir, entry.FullName);
                                if (string.IsNullOrEmpty(entry.Name))
                                {
                                    Directory.CreateDirectory(fullPath);
                                }
                                else
                                {
                                    string dir = Path.GetDirectoryName(fullPath);
                                    if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                                    entry.ExtractToFile(fullPath, true);
                                }
                            }
                        }
                    }
                    try { File.WriteAllText(versionMarker, "fixed_visible"); } catch { }
                }

                if (File.Exists(exePath))
                {
                    ProcessStartInfo psi = new ProcessStartInfo(exePath);
                    psi.WorkingDirectory = targetDir;
                    psi.UseShellExecute = true;
                    Process.Start(psi);
                }
                else
                {
                    MessageBox.Show("Não foi possível localizar o executável principal em:\\n" + targetDir, "Lâmion VIP", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("Erro ao iniciar o Lâmion VIP:\\n\\n" + ex.Message, "Lâmion VIP", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }
}
'''

with open(launcher_cs, "w", encoding="utf-8") as f:
    f.write(launcher_code)

csc_exe = r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
icon_path = os.path.join(src_dir, "LamionApp", "app.ico")
out_exe = os.path.join(dist_dir, "Lamion_VIP.exe")

csc_cmd = [
    csc_exe,
    "/target:winexe",
    "/optimize+",
    "/platform:x64",
    f"/win32icon:{icon_path}",
    f"/resource:{zip_path},package.zip",
    f"/out:{out_exe}",
    launcher_cs,
    "/r:System.Windows.Forms.dll,System.IO.Compression.dll,System.IO.Compression.FileSystem.dll"
]

res = subprocess.run(csc_cmd, capture_output=True, text=True)
if res.returncode != 0:
    print("Erro compilando SingleFileRunner:", res.stderr, res.stdout)
    raise Exception("Falha ao compilar SingleFileRunner")

# Also copy to root folder
desktop_out = os.path.join(base_dir, 'Lamion_TY.exe')
shutil.copy2(out_exe, desktop_out)

print("==================================================")
print(" SUCESSO ABSOLUTO!")
print(" Executável limpo gerado em:", out_exe)
print(" E também atualizado em:", desktop_out)
print(" Tamanho final:", os.path.getsize(out_exe), "bytes")
print("==================================================")
