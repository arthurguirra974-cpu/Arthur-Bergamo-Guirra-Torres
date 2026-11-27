using System;
using System.Collections.Generic;
using System.Management;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using Microsoft.Win32;

internal static class LamionEdid
{
	[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
	private struct Display
	{
		public int cb;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
		public string name;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
		public string description;

		public int flags;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
		public string id;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
		public string key;
	}

	internal static byte[] ReadDriverBlock(string device, string path, int index, byte[] raw)
	{
		string text = LamionGpu.Detect(device, out var _);
		try
		{
			if (text == "AMD")
			{
				return LamionAmdEdid.Read(device, index, raw);
			}
			if (text == "NVIDIA")
			{
				return LamionNvidiaEdid.Read(device, index, raw);
			}
			return ReadWmiBlock(path, index, raw);
		}
		catch (Exception ex)
		{
			if (text != "AMD" && text != "NVIDIA")
			{
				throw;
			}
			try
			{
				return ReadWmiBlock(path, index, raw);
			}
			catch (Exception ex2)
			{
				throw new Exception(text + ": " + ex.Message + " WMI: " + ex2.Message);
			}
		}
	}

	internal static bool MatchesInstance(string instance, string expected)
	{
		if (instance == null || expected == null)
		{
			return false;
		}
		if (instance.Equals(expected, StringComparison.OrdinalIgnoreCase))
		{
			return true;
		}
		if (!instance.StartsWith(expected + "_", StringComparison.OrdinalIgnoreCase))
		{
			return false;
		}
		uint result;
		return uint.TryParse(instance.Substring(expected.Length + 1), out result);
	}

	internal static byte[] ReadWmiBlock(string path, int index, byte[] original)
	{
		string text = "SYSTEM\\CurrentControlSet\\Enum\\";
		string text2 = "\\Device Parameters";
		if (!path.StartsWith(text, StringComparison.OrdinalIgnoreCase) || !path.EndsWith(text2, StringComparison.OrdinalIgnoreCase))
		{
			throw new Exception("Caminho de monitor inválido.");
		}
		string expected = path.Substring(text.Length, path.Length - text.Length - text2.Length);
		using (ManagementObjectSearcher managementObjectSearcher = new ManagementObjectSearcher("root\\wmi", "SELECT * FROM WmiMonitorDescriptorMethods"))
		{
			managementObjectSearcher.Options.Timeout = TimeSpan.FromSeconds(8.0);
			using ManagementObjectCollection managementObjectCollection = managementObjectSearcher.Get();
			foreach (ManagementObject item in managementObjectCollection)
			{
				using (item)
				{
					if (!MatchesInstance(Convert.ToString(item["InstanceName"]), expected) || !Convert.ToBoolean(item["Active"]))
					{
						continue;
					}
					byte[] wmiBlock = GetWmiBlock(item, 0);
					if (original == null || original.Length < 128)
					{
						throw new Exception("EDID original indisponível para conferir a identidade do monitor.");
					}
					for (int i = 0; i < 128; i++)
					{
						if (wmiBlock[i] != original[i])
						{
							throw new Exception("O EDID lido do driver difere do registro. Atualize os monitores antes de tentar novamente.");
						}
					}
					return (index == 0) ? wmiBlock : GetWmiBlock(item, index);
				}
			}
		}
		throw new Exception("O driver não disponibilizou a extensão EDID deste monitor via WMI.");
	}

	private static byte[] GetWmiBlock(ManagementObject monitor, int index)
	{
		using ManagementBaseObject managementBaseObject = monitor.GetMethodParameters("WmiGetMonitorRawEEdidV1Block");
		managementBaseObject["BlockId"] = (byte)index;
		using ManagementBaseObject managementBaseObject2 = monitor.InvokeMethod("WmiGetMonitorRawEEdidV1Block", managementBaseObject, new InvokeMethodOptions
		{
			Timeout = TimeSpan.FromSeconds(8.0)
		});
		if (managementBaseObject2 == null || Convert.ToUInt32(managementBaseObject2["ReturnValue"]) != 0)
		{
			throw new Exception("O driver recusou a leitura da extensão EDID.");
		}
		byte[] array = managementBaseObject2["BlockContent"] as byte[];
		Check(array);
		return array;
	}

	internal static List<byte[]> ReadBlocks(byte[] raw, Dictionary<string, object> overrides, Func<int, byte[]> fallback)
	{
		byte[] array;
		if (overrides.TryGetValue("0", out var value))
		{
			array = value as byte[];
		}
		else
		{
			if (raw == null || raw.Length < 128)
			{
				throw new Exception("Monitor sem EDID válido.");
			}
			array = new byte[128];
			Array.Copy(raw, array, 128);
		}
		Check(array);
		int num = array[126] + 1;
		if (num > 4)
		{
			throw new Exception("EDID requer extensões avançadas ainda não suportadas.");
		}
		List<byte[]> list = new List<byte[]>();
		for (int i = 0; i < num; i++)
		{
			byte[] array2;
			if (overrides.TryGetValue(i.ToString(), out value))
			{
				array2 = value as byte[];
			}
			else if (raw != null && raw.Length >= (i + 1) * 128)
			{
				array2 = new byte[128];
				Array.Copy(raw, i * 128, array2, 0, 128);
			}
			else
			{
				try
				{
					array2 = fallback(i);
				}
				catch (Exception ex)
				{
					throw new Exception("Não foi possível ler a extensão EDID " + i + " pelo registro nem pelo driver. Nenhuma alteração aplicada. Detalhe: " + ex.Message);
				}
			}
			Check(array2);
			list.Add(array2);
		}
		return list;
	}

	[DllImport("user32.dll", CharSet = CharSet.Unicode)]
	private static extern bool EnumDisplayDevices(string device, int index, ref Display data, int flags);

	internal static string MonitorPath(string device)
	{
		if (!Regex.IsMatch(device, "^\\\\\\\\\\.\\\\DISPLAY[0-9]+$"))
		{
			throw new Exception("Monitor inválido.");
		}
		string text = null;
		for (int i = 0; i < 32; i++)
		{
			Display data = new Display
			{
				cb = Marshal.SizeOf(typeof(Display))
			};
			if (!EnumDisplayDevices(device, i, ref data, 1))
			{
				break;
			}
			if ((data.flags & 1) != 0)
			{
				if (text != null)
				{
					throw new Exception("Telas duplicadas: use Estender antes de cadastrar uma resolução.");
				}
				string[] array = (data.id ?? "").Split('#');
				if (array.Length != 4 || !array[0].Equals("\\\\?\\DISPLAY", StringComparison.OrdinalIgnoreCase) || !Regex.IsMatch(array[1], "^[A-Za-z0-9_&.-]+$") || !Regex.IsMatch(array[2], "^[A-Za-z0-9_&.-]+$"))
				{
					throw new Exception("Monitor sem identificação PnP compatível.");
				}
				text = "SYSTEM\\CurrentControlSet\\Enum\\DISPLAY\\" + array[1] + "\\" + array[2] + "\\Device Parameters";
			}
		}
		if (text == null)
		{
			throw new Exception("Monitor ativo não encontrado.");
		}
		return text;
	}

	internal static void Check(byte[] b)
	{
		if (b == null || b.Length != 128)
		{
			throw new Exception("EDID incompleto.");
		}
		int num = 0;
		foreach (byte b2 in b)
		{
			num += b2;
		}
		if ((num & 0xFF) != 0)
		{
			throw new Exception("EDID com checksum inválido.");
		}
	}

	private static void Sum(byte[] b)
	{
		b[127] = 0;
		int num = 0;
		for (int i = 0; i < 127; i++)
		{
			num += b[i];
		}
		b[127] = (byte)((256 - (num & 0xFF)) & 0xFF);
	}

	internal static byte[] Timing(int w, int h, int hz)
	{
		if (w < 320 || w > 4095 || h < 200 || h > 4095 || hz < 20 || hz > 1000)
		{
			throw new Exception("Use largura 320–4095, altura 200–4095 e frequência 20–1000 Hz.");
		}
		int num = 10;
		if (w * 3 == h * 4)
		{
			num = 4;
		}
		else if (w * 9 == h * 16)
		{
			num = 5;
		}
		else if (w * 10 == h * 16)
		{
			num = 6;
		}
		else if (w * 4 == h * 5 || w * 9 == h * 15)
		{
			num = 7;
		}
		double num2 = (1000000.0 / (double)hz - 460.0) / (double)h;
		if (num2 <= 0.0)
		{
			throw new Exception("Frequência inválida.");
		}
		int num3 = Math.Max((int)(460.0 / num2) + 1, 3 + num + 6);
		double num4 = ((double)w + 160.0) * (double)(h + num3) * (double)hz / 1000000.0;
		int num5 = (int)(Math.Floor(num4 / 0.25) * 25.0);
		if (num5 < 1 || num5 > 65535 || num3 > 4095)
		{
			throw new Exception("Modo acima do limite de 655,35 MHz desta integração EDID.");
		}
		return new byte[18]
		{
			(byte)num5,
			(byte)(num5 >> 8),
			(byte)w,
			160,
			(byte)(w >> 8 << 4),
			(byte)h,
			(byte)num3,
			(byte)((h >> 8 << 4) | (num3 >> 8)),
			48,
			32,
			(byte)(0x30 | num),
			0,
			0,
			0,
			0,
			0,
			0,
			26
		};
	}

	internal static List<byte[]> Add(List<byte[]> source, int w, int h, int hz)
	{
		if (source == null || source.Count == 0 || source.Count > 4)
		{
			throw new Exception("Extensões EDID não suportadas.");
		}
		foreach (byte[] item in source)
		{
			Check(item);
		}
		if (source[0][0] != 0 || source[0][1] != byte.MaxValue || source[0][2] != byte.MaxValue || source[0][3] != byte.MaxValue || source[0][4] != byte.MaxValue || source[0][5] != byte.MaxValue || source[0][6] != byte.MaxValue || source[0][7] != 0 || source[0][126] != source.Count - 1)
		{
			throw new Exception("Estrutura EDID inválida.");
		}
		List<byte[]> list = new List<byte[]>();
		foreach (byte[] item2 in source)
		{
			list.Add((byte[])item2.Clone());
		}
		byte[] array = Timing(w, h, hz);
		foreach (byte[] item3 in list)
		{
			int num;
			if (item3 == list[0])
			{
				num = 54;
			}
			else
			{
				num = ((item3[0] == 2 && item3[2] >= 4) ? item3[2] : 128);
			}
			int num2 = ((item3 == list[0]) ? 126 : 127);
			for (int i = num; i + 18 <= num2; i += 18)
			{
				bool flag = true;
				for (int j = 0; j < 18; j++)
				{
					if (item3[i + j] != array[j])
					{
						flag = false;
					}
				}
				if (flag)
				{
					return list;
				}
			}
		}
		for (int i = 72; i <= 108; i += 18)
		{
			bool flag2 = true;
			for (int j = 0; j < 18; j++)
			{
				if (list[0][i + j] != 0 && (j != 3 || list[0][i + j] != 16))
				{
					flag2 = false;
				}
			}
			if (flag2)
			{
				Array.Copy(array, 0, list[0], i, 18);
				Sum(list[0]);
				return list;
			}
		}
		if (list.Count >= 4)
		{
			throw new Exception("Sem espaço livre no EDID. Modos existentes preservados.");
		}
		byte[] array2 = new byte[128];
		array2[0] = 2;
		array2[1] = 3;
		array2[2] = 4;
		Array.Copy(array, 0, array2, 4, 18);
		Sum(array2);
		list.Add(array2);
		list[0][126] = (byte)(list.Count - 1);
		Sum(list[0]);
		return list;
	}

	private static Dictionary<string, object> Values(RegistryKey k)
	{
		Dictionary<string, object> dictionary = new Dictionary<string, object>();
		if (k != null)
		{
			if (k.GetSubKeyNames().Length != 0)
			{
				throw new Exception("Override com estrutura não suportada.");
			}
			string[] valueNames = k.GetValueNames();
			foreach (string text in valueNames)
			{
				if (k.GetValueKind(text) == RegistryValueKind.ExpandString || k.GetValueKind(text) == RegistryValueKind.None)
				{
					throw new Exception("Tipo de override não suportado. Nenhuma alteração realizada.");
				}
				object value = k.GetValue(text, null, RegistryValueOptions.DoNotExpandEnvironmentNames);
				if (!(value is byte[]) && !(value is int) && !(value is string) && !(value is string[]) && !(value is long))
				{
					throw new Exception("Valor de override não suportado.");
				}
				dictionary[text] = value;
			}
		}
		return dictionary;
	}

	private static void Write(RegistryKey k, Dictionary<string, object> v)
	{
		string[] valueNames = k.GetValueNames();
		foreach (string name in valueNames)
		{
			k.DeleteValue(name);
		}
		foreach (KeyValuePair<string, object> item in v)
		{
			k.SetValue(item.Key, item.Value);
		}
	}

	private static bool Equal(Dictionary<string, object> a, Dictionary<string, object> b)
	{
		if (a.Count != b.Count)
		{
			return false;
		}
		foreach (KeyValuePair<string, object> item in a)
		{
			if (!b.TryGetValue(item.Key, out var value))
			{
				return false;
			}
			byte[] array = item.Value as byte[];
			byte[] array2 = value as byte[];
			if (array != null && array2 != null)
			{
				if (array.Length != array2.Length)
				{
					return false;
				}
				for (int i = 0; i < array.Length; i++)
				{
					if (array[i] != array2[i])
					{
						return false;
					}
				}
			}
			else if (!object.Equals(item.Value, value))
			{
				return false;
			}
		}
		return true;
	}

	internal static void Execute(string action, string device, int w, int h, int hz)
	{
		string path = MonitorPath(device);
		using RegistryKey registryKey = Registry.LocalMachine.OpenSubKey(path, writable: true);
		if (registryKey == null)
		{
			throw new Exception("Não foi possível acessar o monitor.");
		}
		Dictionary<string, object> dictionary;
		bool flag;
		using (RegistryKey registryKey2 = registryKey.OpenSubKey("EDID_OVERRIDE"))
		{
			dictionary = Values(registryKey2);
			flag = registryKey2 != null;
		}
		using (RegistryKey registryKey3 = registryKey.OpenSubKey("LamionDisplayBackup"))
		{
			if (action == "restore")
			{
				if (registryKey3 == null || Convert.ToInt32(registryKey3.GetValue("Ready", 0)) != 1)
				{
					throw new Exception("Não há backup do Lâmion para este monitor.");
				}
				using (RegistryKey k = registryKey3.OpenSubKey("Last"))
				{
					if (!Equal(dictionary, Values(k)))
					{
						throw new Exception("Override alterado por outro programa. Restauração cancelada para preservar essas alterações.");
					}
				}
				using RegistryKey k2 = registryKey3.OpenSubKey("Original");
				if (Convert.ToInt32(registryKey3.GetValue("Existed", 0)) == 1)
				{
					using RegistryKey k3 = registryKey.CreateSubKey("EDID_OVERRIDE");
					Write(k3, Values(k2));
				}
				else
				{
					registryKey.DeleteSubKeyTree("EDID_OVERRIDE", throwOnMissingSubKey: false);
				}
			}
			else
			{
				if (!(action == "create"))
				{
					throw new Exception("Ação inválida.");
				}
				byte[] raw = registryKey.GetValue("EDID") as byte[];
				List<byte[]> source = ReadBlocks(raw, dictionary, (int index) => ReadDriverBlock(device, path, index, raw));
				List<byte[]> list = Add(source, w, h, hz);
				if (registryKey3 == null)
				{
					using RegistryKey registryKey4 = registryKey.CreateSubKey("LamionDisplayBackup");
					registryKey4.SetValue("Existed", flag ? 1 : 0);
					using (RegistryKey k2 = registryKey4.CreateSubKey("Original"))
					{
						Write(k2, dictionary);
					}
					registryKey4.SetValue("Ready", 1);
				}
				else
				{
					if (Convert.ToInt32(registryKey3.GetValue("Ready", 0)) != 1)
					{
						throw new Exception("Backup anterior incompleto.");
					}
					using RegistryKey k = registryKey3.OpenSubKey("Last");
					if (!Equal(dictionary, Values(k)))
					{
						throw new Exception("Override alterado por outro programa. Cadastro cancelado para preservar alterações.");
					}
				}
				Dictionary<string, object> dictionary2 = new Dictionary<string, object>(dictionary);
				for (int num = 0; num < list.Count; num++)
				{
					dictionary2[num.ToString()] = list[num];
				}
				try
				{
					using (RegistryKey k3 = registryKey.CreateSubKey("EDID_OVERRIDE"))
					{
						Write(k3, dictionary2);
					}
					using RegistryKey registryKey4 = registryKey.OpenSubKey("LamionDisplayBackup", writable: true);
					using RegistryKey k = registryKey4.CreateSubKey("Last");
					Write(k, dictionary2);
				}
				catch
				{
					if (flag)
					{
						using RegistryKey k3 = registryKey.CreateSubKey("EDID_OVERRIDE");
						Write(k3, dictionary);
					}
					else
					{
						registryKey.DeleteSubKeyTree("EDID_OVERRIDE", throwOnMissingSubKey: false);
					}
					throw;
				}
			}
		}
		if (action == "restore")
		{
			registryKey.DeleteSubKeyTree("LamionDisplayBackup", throwOnMissingSubKey: false);
		}
	}
}
