using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

internal static class UtilityApp
{
	private static Process ownedServer;

	private static void StopServer()
	{
		if (ownedServer == null)
		{
			return;
		}
		try
		{
			if (!ownedServer.HasExited)
			{
				ownedServer.Kill();
			}
		}
		catch
		{
		}
		ownedServer.Dispose();
		ownedServer = null;
	}

	[STAThread]
	private static void Main()
	{
		Application.ApplicationExit += (object s, EventArgs e) =>
		{
			StopServer();
		};
		Application.EnableVisualStyles();
		Application.SetCompatibleTextRenderingDefault(defaultValue: false);
		try
		{
			StartServer();
			Application.Run(new UtilityWindow());
		}
		catch (Exception ex)
		{
			MessageBox.Show(ex.Message, "Lâmion", MessageBoxButtons.OK, MessageBoxIcon.Hand);
		}
	}

	private static void StartServer()
	{
		string baseDirectory = AppDomain.CurrentDomain.BaseDirectory;
		string text = Path.Combine(baseDirectory, "validacao-login");
		string text2 = Path.Combine(text, "iniciar.mjs");
		if (!File.Exists(text2))
		{
			throw new Exception("Mantenha o EXE junto da pasta validacao-login e das DLLs WebView2.");
		}
		if (Ready())
		{
			return;
		}
		string text3 = Path.Combine(baseDirectory, "runtime", "node.exe");
		if (!File.Exists(text3))
		{
			text3 = null;
			string[] array = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator);
			foreach (string text4 in array)
			{
				try
				{
					string text5 = Path.Combine(text4.Trim('"'), "node.exe");
					if (File.Exists(text5))
					{
						text3 = text5;
						break;
					}
				}
				catch
				{
				}
			}
		}
		if (text3 == null)
		{
			throw new Exception("Runtime nao encontrado. Extraia o ZIP completo antes de abrir o painel.");
		}
		ProcessStartInfo processStartInfo = new ProcessStartInfo(text3, "\"" + text2 + "\" --no-browser");
		processStartInfo.WorkingDirectory = text;
		processStartInfo.UseShellExecute = false;
		processStartInfo.CreateNoWindow = true;
		processStartInfo.WindowStyle = ProcessWindowStyle.Hidden;
		ownedServer = Process.Start(processStartInfo);
		for (int j = 0; j < 50; j++)
		{
			if (Ready())
			{
				return;
			}
			if (ownedServer == null || ownedServer.HasExited)
			{
				break;
			}
			Thread.Sleep(150);
		}
		StopServer();
		throw new Exception("Nao foi possivel iniciar o painel local na porta 8795.");
	}

	private static bool Ready()
	{
		try
		{
			HttpWebRequest httpWebRequest = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:8795/api/build");
			httpWebRequest.Proxy = null;
			httpWebRequest.Timeout = 400;
			httpWebRequest.ReadWriteTimeout = 400;
			using WebResponse webResponse = httpWebRequest.GetResponse();
			using StreamReader streamReader = new StreamReader(webResponse.GetResponseStream());
			return streamReader.ReadToEnd().Contains("lamion-dll-compat-v10");
		}
		catch
		{
			return false;
		}
	}
}
