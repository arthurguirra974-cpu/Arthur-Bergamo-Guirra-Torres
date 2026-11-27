using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace SapekasOptimizerDesktop
{
    internal static class Program
    {
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [STAThread]
        private static void Main()
        {
            bool createdNew;
            using (Mutex instanceMutex = new Mutex(true, "Local\\SapekasOptimizerDesktop_v2", out createdNew))
            {
                if (!createdNew)
                {
                    IntPtr existing = FindWindow(null, "Sapekas Optimizer");
                    if (existing != IntPtr.Zero)
                    {
                        ShowWindow(existing, 9); // SW_RESTORE
                        SetForegroundWindow(existing);
                    }
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);

                string baseDir = AppDomain.CurrentDomain.BaseDirectory;
                string distDir = Path.Combine(baseDir, "dist");
                string configuredUrl = ReadConfiguredPanelUrl(Path.Combine(baseDir, "sapekas.config.json"));

                LocalPanelServer localServer = new LocalPanelServer(distDir);
                CrosshairOverlayForm overlay = new CrosshairOverlayForm();

                localServer.CrosshairUpdated += delegate(CrosshairSettings cfg)
                {
                    if (!overlay.IsDisposed)
                    {
                        if (overlay.InvokeRequired)
                        {
                            overlay.BeginInvoke(new Action(delegate { overlay.ApplySettings(cfg); }));
                        }
                        else
                        {
                            overlay.ApplySettings(cfg);
                        }
                    }
                };

                localServer.CrosshairClosed += delegate
                {
                    if (!overlay.IsDisposed)
                    {
                        if (overlay.InvokeRequired)
                        {
                            overlay.BeginInvoke(new Action(delegate { overlay.CloseOverlayCompletely(); }));
                        }
                        else
                        {
                            overlay.CloseOverlayCompletely();
                        }
                    }
                };

                try
                {
                    localServer.Start();
                }
                catch
                {
                }

                Application.ApplicationExit += delegate
                {
                    try { overlay.CloseOverlayCompletely(); } catch { }
                    try { overlay.Dispose(); } catch { }
                    try { localServer.Dispose(); } catch { }
                };

                try
                {
                    MainWindow mainWindow = new MainWindow(configuredUrl, localServer.BaseUrl, overlay);
                    Application.Run(mainWindow);
                }
                finally
                {
                    try { overlay.CloseOverlayCompletely(); } catch { }
                    try { overlay.Dispose(); } catch { }
                    try { localServer.Dispose(); } catch { }
                }
            }
        }

        private static string ReadConfiguredPanelUrl(string configPath)
        {
            try
            {
                if (!File.Exists(configPath)) return "";
                string raw = File.ReadAllText(configPath);
                JavaScriptSerializer js = new JavaScriptSerializer();
                Dictionary<string, object> parsed = js.Deserialize<Dictionary<string, object>>(raw);
                object val;
                if (parsed != null && parsed.TryGetValue("panelUrl", out val) && val != null)
                {
                    string candidate = Convert.ToString(val).Trim();
                    if (candidate.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                        candidate.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                    {
                        return candidate;
                    }
                }
            }
            catch
            {
            }
            return "";
        }
    }
}
