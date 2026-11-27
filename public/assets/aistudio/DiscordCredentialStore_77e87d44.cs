using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

internal class DiscordCredentialStore
{
	private static int Main()
	{
		try
		{
			JavaScriptSerializer javaScriptSerializer = new JavaScriptSerializer();
			string text = Console.In.ReadToEnd();
			if (text.Length > 20000)
			{
				throw new Exception();
			}
			Dictionary<string, object> dictionary = javaScriptSerializer.Deserialize<Dictionary<string, object>>(text);
			string text2 = Convert.ToString(dictionary["action"]);
			string text3 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lamion", "Auth", "discord.dat");
			byte[] bytes = Encoding.UTF8.GetBytes("Lamion.Discord.Remember.v1");
			object value = null;
			switch (text2)
			{
			case "load":
				if (File.Exists(text3))
				{
					if (new FileInfo(text3).Length > 40000)
					{
						throw new Exception();
					}
					value = javaScriptSerializer.DeserializeObject(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(text3), bytes, DataProtectionScope.CurrentUser)));
				}
				break;
			case "clear":
				if (File.Exists(text3))
				{
					File.Delete(text3);
				}
				break;
			case "save":
			{
				string s = javaScriptSerializer.Serialize(dictionary["value"]);
				byte[] bytes2 = ProtectedData.Protect(Encoding.UTF8.GetBytes(s), bytes, DataProtectionScope.CurrentUser);
				Directory.CreateDirectory(Path.GetDirectoryName(text3));
				string text4 = text3 + ".tmp";
				File.WriteAllBytes(text4, bytes2);
				if (File.Exists(text3))
				{
					File.Replace(text4, text3, null);
				}
				else
				{
					File.Move(text4, text3);
				}
				break;
			}
			default:
				throw new Exception();
			}
			Console.Write(javaScriptSerializer.Serialize(new
			{
				ok = true,
				value = value
			}));
			return 0;
		}
		catch
		{
			Console.Write("{\"ok\":false}");
			return 1;
		}
	}
}
