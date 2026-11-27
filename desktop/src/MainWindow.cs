using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SapekasOptimizerDesktop
{
    public sealed class MainWindow : Form
    {
        private const int DWMWA_USE_IMMUTABLE_DARK_MODE = 20;
        private const int DWMWA_USE_IMMUTABLE_DARK_MODE_BEFORE_20H1 = 19;

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

        private readonly string targetUrl;
        private readonly string fallbackLocalUrl;
        private readonly CrosshairOverlayForm overlayForm;
        private readonly WebView2 webView;
        private readonly JavaScriptSerializer json = new JavaScriptSerializer();
        private bool triedLocalFallback = false;

        public MainWindow(string primaryUrl, string localFallbackUrl, CrosshairOverlayForm overlay)
        {
            this.targetUrl = primaryUrl;
            this.fallbackLocalUrl = localFallbackUrl;
            this.overlayForm = overlay;

            this.Text = "Sapekas Optimizer";
            this.StartPosition = FormStartPosition.CenterScreen;
            this.MinimumSize = new Size(1024, 680);
            this.ClientSize = new Size(1340, 840);
            this.BackColor = Color.FromArgb(14, 7, 24);

            TryLoadWindowIcon();
            EnableDarkTitleBar();

            this.webView = new WebView2();
            this.webView.Dock = DockStyle.Fill;
            this.webView.DefaultBackgroundColor = Color.FromArgb(14, 7, 24);
            this.Controls.Add(this.webView);

            this.overlayForm.HotkeyToggled += OnOverlayHotkeyToggled;
            this.Load += OnFormLoad;
        }

        private void TryLoadWindowIcon()
        {
            try
            {
                string iconPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "sapekas-icon.ico");
                if (File.Exists(iconPath))
                {
                    this.Icon = new Icon(iconPath);
                    return;
                }
                Icon exeIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (exeIcon != null)
                {
                    this.Icon = exeIcon;
                }
            }
            catch
            {
            }
        }

        private void EnableDarkTitleBar()
        {
            try
            {
                if (!IsHandleCreated) return;
                int dark = 1;
                if (DwmSetWindowAttribute(this.Handle, DWMWA_USE_IMMUTABLE_DARK_MODE, ref dark, sizeof(int)) != 0)
                {
                    DwmSetWindowAttribute(this.Handle, DWMWA_USE_IMMUTABLE_DARK_MODE_BEFORE_20H1, ref dark, sizeof(int));
                }
            }
            catch
            {
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            EnableDarkTitleBar();
        }

        private async void OnFormLoad(object sender, EventArgs e)
        {
            try
            {
                string userDataDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "SapekasOptimizer",
                    "WebView2Data"
                );
                Directory.CreateDirectory(userDataDir);

                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, userDataDir);
                await this.webView.EnsureCoreWebView2Async(env);

                CoreWebView2 core = this.webView.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsBuiltInErrorPageEnabled = false;

                await core.AddScriptToExecuteOnDocumentCreatedAsync(
                    "window.__SAPEKAS_DESKTOP__ = { isDesktop: true, platform: 'windows-webview2', nativeCrosshair: true, version: '2.0.0' };"
                );

                core.WebMessageReceived += OnWebMessageReceived;
                core.NewWindowRequested += OnNewWindowRequested;
                core.NavigationCompleted += OnNavigationCompleted;

                string startUrl = !string.IsNullOrEmpty(this.targetUrl) ? this.targetUrl : this.fallbackLocalUrl;
                core.Navigate(startUrl);
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Nao foi possivel inicializar o motor de interface nativo (WebView2).\n\nDetalhes: " + ex.Message +
                    "\n\nVerifique se o Microsoft Edge WebView2 Runtime esta instalado no Windows.",
                    "Sapekas Optimizer",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                this.Close();
            }
        }

        private void OnNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            // Keep everything inside our native app window — never launch external Chrome/Edge tabs
            e.Handled = true;
            if (!string.IsNullOrEmpty(e.Uri) && e.Uri.StartsWith("http", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    Uri requested = new Uri(e.Uri);
                    Uri current = new Uri(this.webView.Source.ToString());
                    if (string.Equals(requested.Host, current.Host, StringComparison.OrdinalIgnoreCase))
                    {
                        this.webView.CoreWebView2.Navigate(e.Uri);
                    }
                }
                catch { }
            }
        }

        private void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (!e.IsSuccess && !this.triedLocalFallback && !string.IsNullOrEmpty(this.fallbackLocalUrl))
            {
                this.triedLocalFallback = true;
                this.webView.CoreWebView2.Navigate(this.fallbackLocalUrl);
            }
        }

        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                string raw = e.TryGetWebMessageAsString();
                if (string.IsNullOrEmpty(raw))
                {
                    raw = e.WebMessageAsJson;
                }
                if (string.IsNullOrEmpty(raw)) return;

                Dictionary<string, object> msg = json.Deserialize<Dictionary<string, object>>(raw);
                if (msg == null) return;

                object typeObj;
                if (!msg.TryGetValue("type", out typeObj) || typeObj == null) return;
                string msgType = Convert.ToString(typeObj);

                if (msgType == "crosshair:sync")
                {
                    Dictionary<string, object> configMap = msg;
                    object nestedConfig;
                    if (msg.TryGetValue("config", out nestedConfig) && nestedConfig is IDictionary<string, object>)
                    {
                        Dictionary<string, object> merged = new Dictionary<string, object>((IDictionary<string, object>)nestedConfig);
                        object enabledObj;
                        if (msg.TryGetValue("enabled", out enabledObj)) merged["enabled"] = enabledObj;
                        object hotkeyObj;
                        if (msg.TryGetValue("hotkey", out hotkeyObj)) merged["hotkey"] = hotkeyObj;
                        configMap = merged;
                    }
                    CrosshairSettings settings = CrosshairSettings.FromDictionary(configMap);
                    this.overlayForm.ApplySettings(settings);
                    return;
                }

                if (msgType == "crosshair:close")
                {
                    this.overlayForm.CloseOverlayCompletely();
                    return;
                }

                if (msgType == "window:minimize")
                {
                    this.WindowState = FormWindowState.Minimized;
                    return;
                }

                if (msgType == "window:maximize")
                {
                    this.WindowState = (this.WindowState == FormWindowState.Maximized)
                        ? FormWindowState.Normal
                        : FormWindowState.Maximized;
                    return;
                }

                if (msgType == "window:close")
                {
                    this.Close();
                }
            }
            catch
            {
            }
        }

        private void OnOverlayHotkeyToggled(bool isEnabled)
        {
            try
            {
                if (this.IsDisposed || this.webView == null || this.webView.CoreWebView2 == null) return;
                string payload = "{\"type\":\"crosshair:hotkeyToggled\",\"enabled\":" + (isEnabled ? "true" : "false") + "}";
                if (this.InvokeRequired)
                {
                    this.BeginInvoke(new Action(delegate
                    {
                        if (!this.IsDisposed && this.webView.CoreWebView2 != null)
                        {
                            this.webView.CoreWebView2.PostWebMessageAsJson(payload);
                        }
                    }));
                }
                else
                {
                    this.webView.CoreWebView2.PostWebMessageAsJson(payload);
                }
            }
            catch
            {
            }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            this.overlayForm.HotkeyToggled -= OnOverlayHotkeyToggled;
            this.overlayForm.CloseOverlayCompletely();
            base.OnFormClosing(e);
        }
    }
}
