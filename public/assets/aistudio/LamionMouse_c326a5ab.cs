using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.Win32.SafeHandles;

internal sealed class LamionMouse : NativeWindow, IDisposable
{
	private struct Device
	{
		public IntPtr handle;

		public uint type;
	}

	private struct Registration
	{
		public ushort page;

		public ushort usage;

		public uint flags;

		public IntPtr target;
	}

	private sealed class Samples
	{
		public long last;

		public long first;

		public long x;

		public int count;

		public double seconds;
	}

	private readonly Dictionary<IntPtr, Samples> samples = new Dictionary<IntPtr, Samples>();

	private readonly Action<object> send;

	private readonly Timer timer = new Timer();

	private string request;

	private string mode;

	private bool capturing;

	private IntPtr active;

	private long expires;

	[DllImport("user32.dll")]
	private static extern uint GetRawInputDeviceList([Out] Device[] list, ref uint count, uint size);

	[DllImport("user32.dll", CharSet = CharSet.Unicode)]
	private static extern uint GetRawInputDeviceInfo(IntPtr device, uint command, StringBuilder data, ref uint size);

	[DllImport("user32.dll")]
	private static extern bool RegisterRawInputDevices(Registration[] list, uint count, uint size);

	[DllImport("user32.dll")]
	private static extern uint GetRawInputData(IntPtr input, uint command, IntPtr data, ref uint size, uint header);

	[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
	private static extern SafeFileHandle CreateFile(string path, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);

	[DllImport("hid.dll", SetLastError = true)]
	private static extern bool HidD_GetProductString(SafeFileHandle handle, byte[] buffer, uint length);

	[DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)]
	private static extern uint CM_Locate_DevNode(out uint node, string id, uint flags);

	[DllImport("cfgmgr32.dll")]
	private static extern uint CM_Get_Parent(out uint parent, uint node, uint flags);

	[DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)]
	private static extern uint CM_Get_Device_ID(uint node, StringBuilder id, uint length, uint flags);

	internal LamionMouse(Action<object> callback)
	{
		send = callback;
		CreateHandle(new CreateParams());
		this.timer.Interval = 100;
		Timer timer = this.timer;
		EventHandler value = (object s, EventArgs e) =>
		{
			if (capturing && Stopwatch.GetTimestamp() >= expires)
			{
				Finish();
			}
		};
		timer.Tick += value;
	}

	private static string DevicePath(IntPtr device)
	{
		uint size = 0u;
		GetRawInputDeviceInfo(device, 536870919u, null, ref size);
		if (size == 0)
		{
			return "";
		}
		StringBuilder stringBuilder = new StringBuilder((int)(size + 1));
		GetRawInputDeviceInfo(device, 536870919u, stringBuilder, ref size);
		return stringBuilder.ToString();
	}

	private static string Clean(string value)
	{
		if (string.IsNullOrWhiteSpace(value))
		{
			return null;
		}
		int num = value.LastIndexOf(';');
		return ((num >= 0) ? value.Substring(num + 1) : value).Trim();
	}

	private static bool Generic(string name)
	{
		return string.IsNullOrWhiteSpace(name) || name.IndexOf("HID", StringComparison.OrdinalIgnoreCase) >= 0 || name.IndexOf("USB Input", StringComparison.OrdinalIgnoreCase) >= 0 || name.IndexOf("compliant", StringComparison.OrdinalIgnoreCase) >= 0 || name.IndexOf("compat", StringComparison.OrdinalIgnoreCase) >= 0;
	}

	private static string Product(string path)
	{
		try
		{
			using SafeFileHandle safeFileHandle = CreateFile(path, 0u, 3u, IntPtr.Zero, 3u, 0u, IntPtr.Zero);
			if (!safeFileHandle.IsInvalid)
			{
				byte[] array = new byte[512];
				if (HidD_GetProductString(safeFileHandle, array, (uint)array.Length))
				{
					string text = Encoding.Unicode.GetString(array);
					char[] trimChars = new char[1];
					string text2 = text.TrimEnd(trimChars).Trim();
					if (!Generic(text2))
					{
						return text2;
					}
				}
			}
		}
		catch
		{
		}
		string text3 = null;
		try
		{
			string[] array2 = path.Replace("\\\\?\\", "").Split('#');
			if (array2.Length >= 3)
			{
				string id = array2[0] + "\\" + array2[1] + "\\" + array2[2];
				if (CM_Locate_DevNode(out var node, id, 0u) == 0)
				{
					for (int i = 0; i < 5; i++)
					{
						StringBuilder stringBuilder = new StringBuilder(512);
						if (CM_Get_Device_ID(node, stringBuilder, 512u, 0u) != 0)
						{
							break;
						}
						using (RegistryKey registryKey = Registry.LocalMachine.OpenSubKey("SYSTEM\\CurrentControlSet\\Enum\\" + stringBuilder))
						{
							if (registryKey != null)
							{
								string[] array3 = new string[3] { "FriendlyName", "BusReportedDeviceDesc", "DeviceDesc" };
								foreach (string name in array3)
								{
									string text2 = Clean(Convert.ToString(registryKey.GetValue(name)));
									if (!Generic(text2))
									{
										return text2;
									}
									if (!string.IsNullOrWhiteSpace(text2))
									{
										text3 = text2;
									}
								}
							}
						}
						if (CM_Get_Parent(out var parent, node, 0u) != 0)
						{
							break;
						}
						node = parent;
					}
				}
			}
		}
		catch
		{
		}
		return text3 ?? "Mouse HID (fabricante não informado)";
	}

	private static List<Dictionary<string, object>> Devices()
	{
		uint count = 0u;
		uint size = (uint)Marshal.SizeOf(typeof(Device));
		GetRawInputDeviceList(null, ref count, size);
		List<Dictionary<string, object>> list = new List<Dictionary<string, object>>();
		if (count == 0 || count > 512)
		{
			return list;
		}
		Device[] array = new Device[count];
		if (GetRawInputDeviceList(array, ref count, size) == uint.MaxValue)
		{
			return list;
		}
		for (int i = 0; i < count; i++)
		{
			if (array[i].type == 0)
			{
				string text = DevicePath(array[i].handle);
				list.Add(new Dictionary<string, object>
				{
					{
						"handle",
						array[i].handle.ToInt64().ToString()
					},
					{
						"name",
						Product(text)
					},
					{ "status", "OK" },
					{ "deviceId", text }
				});
			}
		}
		return list;
	}

	internal void Command(Dictionary<string, object> data)
	{
		string requestId = (data.ContainsKey("requestId") ? Convert.ToString(data["requestId"]) : "");
		string text = (data.ContainsKey("action") ? Convert.ToString(data["action"]) : "identify");
		if (text == "cancel")
		{
			Stop();
			return;
		}
		if (text == "identify")
		{
			List<Dictionary<string, object>> devices = Devices();
			send(new
			{
				type = "lamion-mouse",
				requestId = requestId,
				success = true,
				devices = devices
			});
			return;
		}
		if (text != "polling" && text != "dpi")
		{
			send(new
			{
				type = "lamion-mouse",
				requestId = requestId,
				success = false,
				error = "Medição desconhecida."
			});
			return;
		}
		if (capturing)
		{
			send(new
			{
				type = "lamion-mouse",
				requestId = requestId,
				success = false,
				error = "Uma medição já está em andamento."
			});
			return;
		}
		request = requestId;
		mode = text;
		samples.Clear();
		active = IntPtr.Zero;
		capturing = true;
		if (!RegisterRawInputDevices(new Registration[1]
		{
			new Registration
			{
				page = 1,
				usage = 2,
				flags = 256u,
				target = Handle
			}
		}, 1u, (uint)Marshal.SizeOf(typeof(Registration))))
		{
			capturing = false;
			send(new
			{
				type = "lamion-mouse",
				requestId = requestId,
				success = false,
				error = "O Windows não autorizou a leitura Raw Input."
			});
		}
		else
		{
			expires = Stopwatch.GetTimestamp() + 6 * Stopwatch.Frequency;
			timer.Start();
		}
	}

	protected override void WndProc(ref Message message)
	{
		if (capturing && message.Msg == 255)
		{
			uint num = (uint)(8 + IntPtr.Size * 2);
			uint size = 0u;
			GetRawInputData(message.LParam, 268435459u, IntPtr.Zero, ref size, num);
			if (size >= num + 24 && size < 4096)
			{
				IntPtr intPtr = Marshal.AllocHGlobal((int)size);
				try
				{
					if (GetRawInputData(message.LParam, 268435459u, intPtr, ref size, num) != uint.MaxValue && Marshal.ReadInt32(intPtr) == 0)
					{
						IntPtr key = Marshal.ReadIntPtr(intPtr, 8);
						int num2 = Marshal.ReadInt32(intPtr, (int)(num + 12));
						int num3 = Marshal.ReadInt32(intPtr, (int)(num + 16));
						ushort num4 = (ushort)Marshal.ReadInt16(intPtr, (int)num);
						if ((num4 & 1) == 0 && (num2 != 0 || num3 != 0))
						{
							if (!samples.TryGetValue(key, out var value))
							{
								value = new Samples();
								samples[key] = value;
							}
							long timestamp = Stopwatch.GetTimestamp();
							if (value.first == 0)
							{
								value.first = timestamp;
							}
							if (value.last != 0)
							{
								double num5 = (double)(timestamp - value.last) / (double)Stopwatch.Frequency;
								if (num5 > 0.0 && num5 < 0.05)
								{
									value.seconds += num5;
									value.count++;
								}
							}
							value.last = timestamp;
							value.x += num2;
							active = key;
						}
					}
				}
				finally
				{
					Marshal.FreeHGlobal(intPtr);
				}
			}
		}
		base.WndProc(ref message);
	}

	private void Stop()
	{
		capturing = false;
		timer.Stop();
		RegisterRawInputDevices(new Registration[1]
		{
			new Registration
			{
				page = 1,
				usage = 2,
				flags = 1u,
				target = IntPtr.Zero
			}
		}, 1u, (uint)Marshal.SizeOf(typeof(Registration)));
	}

	private void Finish()
	{
		Stop();
		Samples samples = null;
		IntPtr device = IntPtr.Zero;
		int num = 0;
		foreach (KeyValuePair<IntPtr, Samples> sample in this.samples)
		{
			if (sample.Value.count > 10)
			{
				num++;
			}
			if (samples == null || sample.Value.count > samples.count)
			{
				samples = sample.Value;
				device = sample.Key;
			}
		}
		if (samples == null || samples.count < 30 || samples.seconds < 0.1 || num > 1)
		{
			send(new
			{
				type = "lamion-mouse",
				requestId = request,
				success = false,
				error = ((num > 1) ? "Mova somente um mouse durante a medição." : "Não houve movimento suficiente. Tente novamente movendo o mouse.")
			});
			return;
		}
		double value = Math.Round((double)samples.count / samples.seconds);
		double num2 = Math.Round((double)Math.Abs(samples.x) * 2.54 / 10.0);
		string name = Product(DevicePath(device));
		if (mode == "dpi" && num2 < 50.0)
		{
			send(new
			{
				type = "lamion-mouse",
				requestId = request,
				success = false,
				error = "Deslocamento insuficiente. Mova 10 cm na horizontal, em uma direção."
			});
		}
		else
		{
			send(new
			{
				type = "lamion-mouse",
				requestId = request,
				success = true,
				name = name,
				deviceId = DevicePath(device),
				pollingHz = ((mode == "polling") ? new double?(value) : ((double?)null)),
				dpiEstimate = ((mode == "dpi") ? new double?(num2) : ((double?)null)),
				estimated = true,
				samples = samples.count
			});
		}
	}

	public void Dispose()
	{
		Stop();
		timer.Dispose();
		DestroyHandle();
	}
}
