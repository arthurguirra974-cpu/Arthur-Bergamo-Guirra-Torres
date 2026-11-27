using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace SapekasOptimizerDesktop
{
    /// <summary>
    /// Embedded loopback HTTP server serving static dist/ assets (zero Node.js dependency)
    /// and local /api/native/crosshair endpoints for seamless desktop IPC.
    /// </summary>
    public sealed class LocalPanelServer : IDisposable
    {
        private readonly string distRoot;
        private readonly int port;
        private readonly HttpListener listener;
        private readonly Thread workerThread;
        private readonly JavaScriptSerializer json = new JavaScriptSerializer();
        private volatile bool running;

        public event Action<CrosshairSettings> CrosshairUpdated;
        public event Action CrosshairClosed;

        public string BaseUrl
        {
            get { return "http://127.0.0.1:" + port; }
        }

        public LocalPanelServer(string distDirectory)
        {
            this.distRoot = Path.GetFullPath(distDirectory);
            this.port = FindFreeLoopbackPort();
            this.listener = new HttpListener();
            this.listener.Prefixes.Add(this.BaseUrl + "/");
            this.workerThread = new Thread(ListenLoop);
            this.workerThread.IsBackground = true;
        }

        public void Start()
        {
            if (running) return;
            running = true;
            listener.Start();
            workerThread.Start();
        }

        private static int FindFreeLoopbackPort()
        {
            TcpListener probe = new TcpListener(IPAddress.Loopback, 0);
            probe.Start();
            int freePort = ((IPEndPoint)probe.LocalEndpoint).Port;
            probe.Stop();
            return freePort;
        }

        private void ListenLoop()
        {
            while (running)
            {
                try
                {
                    HttpListenerContext ctx = listener.GetContext();
                    ThreadPool.QueueUserWorkItem(delegate { HandleRequest(ctx); });
                }
                catch (HttpListenerException)
                {
                    if (!running) break;
                }
                catch (ObjectDisposedException)
                {
                    break;
                }
                catch
                {
                }
            }
        }

        private void HandleRequest(HttpListenerContext ctx)
        {
            try
            {
                string rawPath = ctx.Request.Url.AbsolutePath;
                if (rawPath == "/api/native/crosshair" && ctx.Request.HttpMethod == "POST")
                {
                    using (StreamReader reader = new StreamReader(ctx.Request.InputStream, Encoding.UTF8))
                    {
                        string body = reader.ReadToEnd();
                        Dictionary<string, object> payload = json.Deserialize<Dictionary<string, object>>(body);
                        CrosshairSettings cfg = CrosshairSettings.FromDictionary(payload);
                        if (CrosshairUpdated != null) CrosshairUpdated(cfg);
                    }
                    WriteJson(ctx.Response, 200, "{\"ok\":true,\"native\":true}");
                    return;
                }

                if (rawPath == "/api/native/crosshair/close" && ctx.Request.HttpMethod == "POST")
                {
                    if (CrosshairClosed != null) CrosshairClosed();
                    WriteJson(ctx.Response, 200, "{\"ok\":true}");
                    return;
                }

                if (rawPath == "/api/native/health")
                {
                    WriteJson(ctx.Response, 200, "{\"ok\":true,\"platform\":\"windows-webview2\"}");
                    return;
                }

                ServeStaticFile(ctx.Response, rawPath);
            }
            catch
            {
                try { ctx.Response.StatusCode = 500; ctx.Response.Close(); }
                catch { }
            }
        }

        private void ServeStaticFile(HttpListenerResponse resp, string urlPath)
        {
            string rel = (urlPath ?? "/").TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            if (string.IsNullOrEmpty(rel)) rel = "index.html";

            string candidate = Path.GetFullPath(Path.Combine(distRoot, rel));
            if (!candidate.StartsWith(distRoot, StringComparison.OrdinalIgnoreCase) || !File.Exists(candidate))
            {
                candidate = Path.Combine(distRoot, "index.html");
            }

            if (!File.Exists(candidate))
            {
                byte[] missing = Encoding.UTF8.GetBytes("Sapekas Optimizer: build dist/ nao encontrado.");
                resp.StatusCode = 404;
                resp.ContentType = "text/plain; charset=utf-8";
                resp.ContentLength64 = missing.Length;
                resp.OutputStream.Write(missing, 0, missing.Length);
                resp.Close();
                return;
            }

            byte[] bytes = File.ReadAllBytes(candidate);
            resp.StatusCode = 200;
            resp.ContentType = GetMimeType(candidate);
            resp.ContentLength64 = bytes.Length;
            resp.OutputStream.Write(bytes, 0, bytes.Length);
            resp.Close();
        }

        private static void WriteJson(HttpListenerResponse resp, int status, string jsonBody)
        {
            byte[] buf = Encoding.UTF8.GetBytes(jsonBody);
            resp.StatusCode = status;
            resp.ContentType = "application/json; charset=utf-8";
            resp.ContentLength64 = buf.Length;
            resp.OutputStream.Write(buf, 0, buf.Length);
            resp.Close();
        }

        private static string GetMimeType(string filePath)
        {
            string ext = Path.GetExtension(filePath).ToLowerInvariant();
            if (ext == ".html") return "text/html; charset=utf-8";
            if (ext == ".js" || ext == ".mjs") return "application/javascript; charset=utf-8";
            if (ext == ".css") return "text/css; charset=utf-8";
            if (ext == ".json" || ext == ".webmanifest") return "application/json; charset=utf-8";
            if (ext == ".png") return "image/png";
            if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
            if (ext == ".svg") return "image/svg+xml";
            if (ext == ".ico") return "image/x-icon";
            if (ext == ".woff2") return "font/woff2";
            return "application/octet-stream";
        }

        public void Dispose()
        {
            running = false;
            try { listener.Stop(); } catch { }
            try { listener.Close(); } catch { }
        }
    }
}
