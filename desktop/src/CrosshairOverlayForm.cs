using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

namespace SapekasOptimizerDesktop
{
    public sealed class CrosshairSettings
    {
        public bool Enabled;
        public string Style = "cross-dot";
        public string ColorHex = "#facc15";
        public int Size = 14;
        public int Thickness = 3;
        public int Gap = 6;
        public int Opacity = 100;
        public bool Outline = true;
        public int OutlineWidth = 1;
        public bool CenterDot = true;
        public int DotSize = 3;
        public int OffsetX = 0;
        public int OffsetY = 0;
        public string Hotkey = "F8";

        public CrosshairSettings Clone()
        {
            CrosshairSettings copy = new CrosshairSettings();
            copy.Enabled = this.Enabled;
            copy.Style = this.Style;
            copy.ColorHex = this.ColorHex;
            copy.Size = this.Size;
            copy.Thickness = this.Thickness;
            copy.Gap = this.Gap;
            copy.Opacity = this.Opacity;
            copy.Outline = this.Outline;
            copy.OutlineWidth = this.OutlineWidth;
            copy.CenterDot = this.CenterDot;
            copy.DotSize = this.DotSize;
            copy.OffsetX = this.OffsetX;
            copy.OffsetY = this.OffsetY;
            copy.Hotkey = this.Hotkey;
            return copy;
        }

        public static CrosshairSettings FromDictionary(IDictionary<string, object> dict)
        {
            CrosshairSettings cfg = new CrosshairSettings();
            if (dict == null) return cfg;

            cfg.Enabled = ReadBool(dict, "enabled", false);
            cfg.Style = ReadString(dict, "style", "cross-dot");
            cfg.ColorHex = ReadString(dict, "color", "#facc15");
            cfg.Size = Clamp(ReadInt(dict, "size", 14), 2, 40);
            cfg.Thickness = Clamp(ReadInt(dict, "thickness", 3), 1, 8);
            cfg.Gap = Clamp(ReadInt(dict, "gap", 6), 0, 20);
            cfg.Opacity = Clamp(ReadInt(dict, "opacity", 100), 20, 100);
            cfg.Outline = ReadBool(dict, "outline", true);
            cfg.OutlineWidth = Clamp(ReadInt(dict, "outlineWidth", 1), 1, 3);
            cfg.CenterDot = ReadBool(dict, "centerDot", true);
            cfg.DotSize = Clamp(ReadInt(dict, "dotSize", 3), 1, 10);
            cfg.OffsetX = Clamp(ReadInt(dict, "offsetX", 0), -30, 30);
            cfg.OffsetY = Clamp(ReadInt(dict, "offsetY", 0), -30, 30);
            cfg.Hotkey = ReadString(dict, "hotkey", "F8");
            return cfg;
        }

        private static int Clamp(int value, int min, int max)
        {
            if (value < min) return min;
            if (value > max) return max;
            return value;
        }

        private static string ReadString(IDictionary<string, object> d, string key, string fallback)
        {
            object v;
            if (!d.TryGetValue(key, out v) || v == null) return fallback;
            string s = Convert.ToString(v, CultureInfo.InvariantCulture);
            return string.IsNullOrEmpty(s) ? fallback : s;
        }

        private static bool ReadBool(IDictionary<string, object> d, string key, bool fallback)
        {
            object v;
            if (!d.TryGetValue(key, out v) || v == null) return fallback;
            try { return Convert.ToBoolean(v, CultureInfo.InvariantCulture); }
            catch { return fallback; }
        }

        private static int ReadInt(IDictionary<string, object> d, string key, int fallback)
        {
            object v;
            if (!d.TryGetValue(key, out v) || v == null) return fallback;
            try { return Convert.ToInt32(Math.Round(Convert.ToDouble(v, CultureInfo.InvariantCulture))); }
            catch { return fallback; }
        }
    }

    /// <summary>
    /// Independent borderless, transparent (per-pixel alpha UpdateLayeredWindow), TopMost,
    /// click-through Windows overlay window for Mira Fixa.
    /// Never follows the mouse, stays pinned above borderless games even when the main panel
    /// is minimized, supports global Windows hotkeys, and destroys cleanly on disable/exit.
    /// </summary>
    public sealed class CrosshairOverlayForm : Form
    {
        private const int OverlayCanvasSize = 220;
        private const int WS_EX_LAYERED = 0x00080000;
        private const int WS_EX_TRANSPARENT = 0x00000020;
        private const int WS_EX_TOPMOST = 0x00000008;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_NOACTIVATE = 0x08000000;

        private const int WM_NCHITTEST = 0x0084;
        private const int HTTRANSPARENT = -1;
        private const int WM_HOTKEY = 0x0312;
        private const int WM_ERASEBKGND = 0x0014;

        private const int HOTKEY_ID_TOGGLE = 0x534B;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOACTIVATE = 0x0010;

        private const byte AC_SRC_OVER = 0x00;
        private const byte AC_SRC_ALPHA = 0x01;
        private const int ULW_ALPHA = 0x00000002;

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT
        {
            public int X;
            public int Y;
            public POINT(int x, int y) { X = x; Y = y; }
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct SIZE
        {
            public int Width;
            public int Height;
            public SIZE(int w, int h) { Width = w; Height = h; }
        }

        [StructLayout(LayoutKind.Sequential, Pack = 1)]
        private struct BLENDFUNCTION
        {
            public byte BlendOp;
            public byte BlendFlags;
            public byte SourceConstantAlpha;
            public byte AlphaFormat;
        }

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool UpdateLayeredWindow(
            IntPtr hwnd,
            IntPtr hdcDst,
            ref POINT pptDst,
            ref SIZE psize,
            IntPtr hdcSrc,
            ref POINT pptSrc,
            uint crKey,
            ref BLENDFUNCTION pblend,
            uint dwFlags);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern IntPtr GetDC(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);

        [DllImport("gdi32.dll", SetLastError = true)]
        private static extern IntPtr CreateCompatibleDC(IntPtr hDC);

        [DllImport("gdi32.dll", SetLastError = true)]
        private static extern bool DeleteDC(IntPtr hdc);

        [DllImport("gdi32.dll")]
        private static extern IntPtr SelectObject(IntPtr hDC, IntPtr hObject);

        [DllImport("gdi32.dll", SetLastError = true)]
        private static extern bool DeleteObject(IntPtr hObject);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        private readonly Timer topmostTimer;
        private CrosshairSettings currentSettings;
        private string registeredHotkeyName = "";
        private bool hotkeyActive = false;

        public event Action<bool> HotkeyToggled;

        public CrosshairOverlayForm()
        {
            this.currentSettings = new CrosshairSettings();
            this.Text = "Sapekas Mira Fixa";
            this.FormBorderStyle = FormBorderStyle.None;
            this.ShowInTaskbar = false;
            this.TopMost = true;
            this.StartPosition = FormStartPosition.Manual;
            this.Size = new Size(OverlayCanvasSize, OverlayCanvasSize);
            this.CausesValidation = false;

            this.topmostTimer = new Timer();
            this.topmostTimer.Interval = 250;
            this.topmostTimer.Tick += OnTopmostTick;

            SystemEvents.DisplaySettingsChanged += OnDisplaySettingsChanged;
        }

        protected override bool ShowWithoutActivation
        {
            get { return true; }
        }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ExStyle |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
                return cp;
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            RegisterConfiguredHotkey(currentSettings.Hotkey);
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == WM_NCHITTEST)
            {
                m.Result = new IntPtr(HTTRANSPARENT);
                return;
            }
            if (m.Msg == WM_ERASEBKGND)
            {
                m.Result = new IntPtr(1);
                return;
            }
            if (m.Msg == WM_HOTKEY && m.WParam.ToInt32() == HOTKEY_ID_TOGGLE)
            {
                bool nextEnabled = !currentSettings.Enabled;
                currentSettings.Enabled = nextEnabled;
                ApplyVisibilityAndRender();
                if (HotkeyToggled != null)
                {
                    HotkeyToggled(nextEnabled);
                }
                return;
            }
            base.WndProc(ref m);
        }

        private void OnDisplaySettingsChanged(object sender, EventArgs e)
        {
            if (!IsDisposed && currentSettings.Enabled)
            {
                if (InvokeRequired)
                {
                    BeginInvoke(new Action(ApplyVisibilityAndRender));
                }
                else
                {
                    ApplyVisibilityAndRender();
                }
            }
        }

        private void OnTopmostTick(object sender, EventArgs e)
        {
            if (IsDisposed || !currentSettings.Enabled || !IsHandleCreated) return;
            SetWindowPos(this.Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }

        public void ApplySettings(CrosshairSettings next)
        {
            if (next == null) return;
            this.currentSettings = next.Clone();
            if (IsHandleCreated && !string.Equals(registeredHotkeyName, this.currentSettings.Hotkey, StringComparison.OrdinalIgnoreCase))
            {
                RegisterConfiguredHotkey(this.currentSettings.Hotkey);
            }
            ApplyVisibilityAndRender();
        }

        public void RegisterToggleHotkey(string hotkeyName)
        {
            this.currentSettings.Hotkey = string.IsNullOrEmpty(hotkeyName) ? "F8" : hotkeyName;
            if (!IsHandleCreated)
            {
                CreateHandle();
            }
            RegisterConfiguredHotkey(this.currentSettings.Hotkey);
        }

        private void ApplyVisibilityAndRender()
        {
            if (IsDisposed) return;

            if (!currentSettings.Enabled)
            {
                topmostTimer.Stop();
                if (this.Visible)
                {
                    this.Hide();
                }
                return;
            }

            if (!IsHandleCreated)
            {
                CreateHandle();
            }

            Rectangle screen = Screen.PrimaryScreen.Bounds;
            int targetX = screen.X + (screen.Width - OverlayCanvasSize) / 2 + currentSettings.OffsetX;
            int targetY = screen.Y + (screen.Height - OverlayCanvasSize) / 2 + currentSettings.OffsetY;
            this.Location = new Point(targetX, targetY);

            if (!this.Visible)
            {
                this.Show();
            }

            RenderLayeredBitmap(targetX, targetY);
            SetWindowPos(this.Handle, HWND_TOPMOST, targetX, targetY, OverlayCanvasSize, OverlayCanvasSize, SWP_NOACTIVATE);
            topmostTimer.Start();
        }

        private void RenderLayeredBitmap(int screenX, int screenY)
        {
            using (Bitmap bmp = new Bitmap(OverlayCanvasSize, OverlayCanvasSize, PixelFormat.Format32bppPArgb))
            {
                using (Graphics g = Graphics.FromImage(bmp))
                {
                    g.Clear(Color.Transparent);
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                    DrawCrosshair(g, currentSettings);
                }

                IntPtr screenDc = GetDC(IntPtr.Zero);
                IntPtr memDc = CreateCompatibleDC(screenDc);
                IntPtr hBitmap = IntPtr.Zero;
                IntPtr oldBitmap = IntPtr.Zero;

                try
                {
                    hBitmap = bmp.GetHbitmap(Color.FromArgb(0));
                    oldBitmap = SelectObject(memDc, hBitmap);

                    SIZE size = new SIZE(OverlayCanvasSize, OverlayCanvasSize);
                    POINT srcPos = new POINT(0, 0);
                    POINT dstPos = new POINT(screenX, screenY);

                    byte alphaByte = (byte)Math.Max(30, Math.Min(255, (int)Math.Round((currentSettings.Opacity / 100.0) * 255.0)));
                    BLENDFUNCTION blend = new BLENDFUNCTION();
                    blend.BlendOp = AC_SRC_OVER;
                    blend.BlendFlags = 0;
                    blend.SourceConstantAlpha = alphaByte;
                    blend.AlphaFormat = AC_SRC_ALPHA;

                    UpdateLayeredWindow(this.Handle, screenDc, ref dstPos, ref size, memDc, ref srcPos, 0, ref blend, ULW_ALPHA);
                }
                finally
                {
                    if (oldBitmap != IntPtr.Zero) SelectObject(memDc, oldBitmap);
                    if (hBitmap != IntPtr.Zero) DeleteObject(hBitmap);
                    if (memDc != IntPtr.Zero) DeleteDC(memDc);
                    if (screenDc != IntPtr.Zero) ReleaseDC(IntPtr.Zero, screenDc);
                }
            }
        }

        private static Color ParseHexColor(string hex)
        {
            try
            {
                string clean = (hex ?? "#facc15").Trim();
                if (!clean.StartsWith("#")) clean = "#" + clean;
                if (clean.Length == 7)
                {
                    return ColorTranslator.FromHtml(clean);
                }
            }
            catch { }
            return Color.FromArgb(250, 204, 21);
        }

        private static void DrawCrosshair(Graphics gr, CrosshairSettings cfg)
        {
            float cx = OverlayCanvasSize / 2f;
            float cy = OverlayCanvasSize / 2f;
            float size = cfg.Size;
            float t = Math.Max(1f, cfg.Thickness);
            float halfT = t / 2f;
            float gap = cfg.Gap;
            float ow = cfg.Outline ? cfg.OutlineWidth : 0f;

            Color mainColor = ParseHexColor(cfg.ColorHex);
            Color outlineColor = Color.FromArgb(235, 6, 6, 10);

            if (cfg.Style == "cross" || cfg.Style == "cross-dot")
            {
                DrawBar(gr, cx - halfT, cy - gap - size, t, size, mainColor, outlineColor, ow);
                DrawBar(gr, cx - halfT, cy + gap, t, size, mainColor, outlineColor, ow);
                DrawBar(gr, cx - gap - size, cy - halfT, size, t, mainColor, outlineColor, ow);
                DrawBar(gr, cx + gap, cy - halfT, size, t, mainColor, outlineColor, ow);
            }
            else if (cfg.Style == "x")
            {
                float d1 = gap * 0.72f;
                float d2 = (gap + size) * 0.72f;
                if (ow > 0)
                {
                    using (Pen op = new Pen(outlineColor, t + ow * 2f))
                    {
                        gr.DrawLine(op, cx - d2, cy - d2, cx - d1, cy - d1);
                        gr.DrawLine(op, cx + d1, cy - d1, cx + d2, cy - d2);
                        gr.DrawLine(op, cx - d2, cy + d2, cx - d1, cy + d1);
                        gr.DrawLine(op, cx + d1, cy + d1, cx + d2, cy + d2);
                    }
                }
                using (Pen p = new Pen(mainColor, t))
                {
                    gr.DrawLine(p, cx - d2, cy - d2, cx - d1, cy - d1);
                    gr.DrawLine(p, cx + d1, cy - d1, cx + d2, cy - d2);
                    gr.DrawLine(p, cx - d2, cy + d2, cx - d1, cy + d1);
                    gr.DrawLine(p, cx + d1, cy + d1, cx + d2, cy + d2);
                }
            }
            else if (cfg.Style == "circle-dot")
            {
                float radius = Math.Max(4f, size);
                if (ow > 0)
                {
                    using (Pen op = new Pen(outlineColor, t + ow * 2f))
                    {
                        gr.DrawEllipse(op, cx - radius, cy - radius, radius * 2f, radius * 2f);
                    }
                }
                using (Pen p = new Pen(mainColor, t))
                {
                    gr.DrawEllipse(p, cx - radius, cy - radius, radius * 2f, radius * 2f);
                }
            }
            else if (cfg.Style == "brackets")
            {
                float span = gap + size;
                float arm = Math.Max(4f, size * 0.58f);
                DrawBar(gr, cx - span, cy - span, arm, t, mainColor, outlineColor, ow);
                DrawBar(gr, cx - span, cy - span, t, arm, mainColor, outlineColor, ow);
                DrawBar(gr, cx + span - arm, cy - span, arm, t, mainColor, outlineColor, ow);
                DrawBar(gr, cx + span - t, cy - span, t, arm, mainColor, outlineColor, ow);
                DrawBar(gr, cx - span, cy + span - t, arm, t, mainColor, outlineColor, ow);
                DrawBar(gr, cx - span, cy + span - arm, t, arm, mainColor, outlineColor, ow);
                DrawBar(gr, cx + span - arm, cy + span - t, arm, t, mainColor, outlineColor, ow);
                DrawBar(gr, cx + span - t, cy + span - arm, t, arm, mainColor, outlineColor, ow);
            }

            if (cfg.Style == "dot" || cfg.Style == "cross-dot" || cfg.Style == "circle-dot" || cfg.CenterDot)
            {
                float ds = Math.Max(2f, cfg.Style == "dot" ? Math.Max(cfg.DotSize, t + 1.5f) : cfg.DotSize);
                if (ow > 0)
                {
                    using (SolidBrush ob = new SolidBrush(outlineColor))
                    {
                        gr.FillEllipse(ob, cx - ds / 2f - ow, cy - ds / 2f - ow, ds + ow * 2f, ds + ow * 2f);
                    }
                }
                using (SolidBrush b = new SolidBrush(mainColor))
                {
                    gr.FillEllipse(b, cx - ds / 2f, cy - ds / 2f, ds, ds);
                }
            }
        }

        private static void DrawBar(Graphics gr, float x, float y, float w, float h, Color fg, Color outline, float ow)
        {
            if (ow > 0)
            {
                using (SolidBrush ob = new SolidBrush(outline))
                {
                    gr.FillRectangle(ob, x - ow, y - ow, w + ow * 2f, h + ow * 2f);
                }
            }
            using (SolidBrush fb = new SolidBrush(fg))
            {
                gr.FillRectangle(fb, x, y, w, h);
            }
        }

        private void RegisterConfiguredHotkey(string keyName)
        {
            if (!IsHandleCreated) return;
            if (hotkeyActive)
            {
                UnregisterHotKey(this.Handle, HOTKEY_ID_TOGGLE);
                hotkeyActive = false;
            }
            uint vk = MapVirtualKey(keyName);
            hotkeyActive = RegisterHotKey(this.Handle, HOTKEY_ID_TOGGLE, 0, vk);
            registeredHotkeyName = string.IsNullOrEmpty(keyName) ? "F8" : keyName;
        }

        private static uint MapVirtualKey(string keyName)
        {
            string norm = (keyName ?? "F8").Trim().ToUpperInvariant();
            if (norm == "F4") return 0x73;
            if (norm == "F6") return 0x75;
            if (norm == "F7") return 0x76;
            if (norm == "F8") return 0x77;
            if (norm == "F9") return 0x78;
            if (norm == "F10") return 0x79;
            if (norm == "INSERT") return 0x2D;
            if (norm == "HOME") return 0x24;
            return 0x77; // Default F8
        }

        public void CloseOverlayCompletely()
        {
            topmostTimer.Stop();
            currentSettings.Enabled = false;
            if (IsHandleCreated)
            {
                if (hotkeyActive)
                {
                    UnregisterHotKey(this.Handle, HOTKEY_ID_TOGGLE);
                    hotkeyActive = false;
                }
                this.Hide();
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                SystemEvents.DisplaySettingsChanged -= OnDisplaySettingsChanged;
                topmostTimer.Stop();
                topmostTimer.Dispose();
                if (IsHandleCreated && hotkeyActive)
                {
                    UnregisterHotKey(this.Handle, HOTKEY_ID_TOGGLE);
                    hotkeyActive = false;
                }
            }
            base.Dispose(disposing);
        }
    }
}
