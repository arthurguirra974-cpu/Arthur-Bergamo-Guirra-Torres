using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

internal static class LamionRememberLogin
{
	private static readonly byte[] entropy = Encoding.UTF8.GetBytes("Lamion.RememberLogin.v1");

	private static string FileName => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lamion", "Auth", "login.dat");

	internal static byte[] Protect(string value)
	{
		return ProtectedData.Protect(Encoding.UTF8.GetBytes(value), entropy, DataProtectionScope.CurrentUser);
	}

	internal static string Unprotect(byte[] value)
	{
		return Encoding.UTF8.GetString(ProtectedData.Unprotect(value, entropy, DataProtectionScope.CurrentUser));
	}

	internal static object Command(Dictionary<string, object> data)
	{
		JavaScriptSerializer javaScriptSerializer = new JavaScriptSerializer();
		string text = (data.ContainsKey("action") ? Convert.ToString(data["action"]) : "load");
		try
		{
			switch (text)
			{
			case "clear":
				if (File.Exists(FileName))
				{
					File.Delete(FileName);
				}
				return new
				{
					type = "lamion-login-cleared",
					saved = true
				};
			case "load":
			{
				if (!File.Exists(FileName))
				{
					return new
					{
						type = "lamion-login-state",
						remember = false,
						username = "",
						password = ""
					};
				}
				if (new FileInfo(FileName).Length > 16384)
				{
					throw new Exception("Arquivo de login inválido.");
				}
				Dictionary<string, string> dictionary = javaScriptSerializer.Deserialize<Dictionary<string, string>>(Unprotect(File.ReadAllBytes(FileName)));
				if (dictionary == null || !dictionary.ContainsKey("username") || !dictionary.ContainsKey("password"))
				{
					throw new Exception("Login salvo inválido.");
				}
				return new
				{
					type = "lamion-login-state",
					remember = true,
					username = dictionary["username"],
					password = dictionary["password"]
				};
			}
			case "save":
			{
				string text2 = (data.ContainsKey("username") ? Convert.ToString(data["username"]) : "");
				string text3 = (data.ContainsKey("password") ? Convert.ToString(data["password"]) : "");
				if (text2.Length > 64 || text3.Length > 256)
				{
					throw new Exception("Nome ou senha muito longos.");
				}
				byte[] bytes = Protect(javaScriptSerializer.Serialize(new
				{
					username = text2,
					password = text3
				}));
				Directory.CreateDirectory(Path.GetDirectoryName(FileName));
				string text4 = FileName + ".tmp";
				try
				{
					File.WriteAllBytes(text4, bytes);
					if (File.Exists(FileName))
					{
						File.Replace(text4, FileName, null);
					}
					else
					{
						File.Move(text4, FileName);
					}
				}
				finally
				{
					if (File.Exists(text4))
					{
						File.Delete(text4);
					}
				}
				return new
				{
					type = "lamion-login-saved",
					saved = true
				};
			}
			default:
				throw new Exception("Ação de login inválida.");
			}
		}
		catch
		{
			return new
			{
				type = "lamion-login-error",
				message = "Não foi possível acessar o login salvo neste usuário do Windows."
			};
		}
	}
}
