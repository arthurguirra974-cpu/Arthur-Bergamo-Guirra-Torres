using System;
using System.Runtime.InteropServices;

internal static class LamionGpu
{
	[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
	private struct Device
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

	[DllImport("user32.dll", CharSet = CharSet.Unicode)]
	private static extern bool EnumDisplayDevices(string device, int index, ref Device data, int flags);

	internal static string Vendor(string id)
	{
		id = (id ?? "").ToUpperInvariant();
		if (id.Contains("VEN_10DE"))
		{
			return "NVIDIA";
		}
		if (id.Contains("VEN_1002"))
		{
			return "AMD";
		}
		if (id.Contains("VEN_8086"))
		{
			return "Intel";
		}
		return "Windows";
	}

	internal static string Detect(string display, out string name)
	{
		for (int i = 0; i < 128; i++)
		{
			Device data = new Device
			{
				cb = Marshal.SizeOf(typeof(Device))
			};
			if (!EnumDisplayDevices(null, i, ref data, 0))
			{
				break;
			}
			if (string.Equals(data.name, display, StringComparison.OrdinalIgnoreCase))
			{
				name = data.description;
				return Vendor(data.id);
			}
		}
		name = "Adaptador não identificado";
		return "Windows";
	}
}
