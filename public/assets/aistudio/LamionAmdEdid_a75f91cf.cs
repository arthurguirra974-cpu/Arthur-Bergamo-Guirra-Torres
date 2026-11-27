using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

internal static class LamionAmdEdid
{
	internal struct Adapter
	{
		public int size;

		public int index;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
		public string udid;

		public int bus;

		public int device;

		public int function;

		public int vendor;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
		public string name;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
		public string display;

		public int present;

		public int exist;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
		public string driver;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
		public string driverExt;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
		public string pnp;

		public int osIndex;
	}

	private struct DisplayId
	{
		public int logical;

		public int physical;

		public int logicalAdapter;

		public int physicalAdapter;
	}

	internal struct Display
	{
		private DisplayId id;

		public int controller;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
		public string name;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
		public string manufacturer;

		public int type;

		public int output;

		public int connector;

		public int mask;

		public int value;

		public int Logical => id.logical;
	}

	internal struct Edid
	{
		public int size;

		public int flag;

		public int length;

		public int index;

		[MarshalAs(UnmanagedType.ByValArray, SizeConst = 256)]
		public byte[] bytes;

		[MarshalAs(UnmanagedType.ByValArray, SizeConst = 4)]
		public int[] reserved;
	}

	[UnmanagedFunctionPointer(CallingConvention.StdCall)]
	private delegate IntPtr Allocate(int bytes);

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int Create(Allocate allocate, int connected);

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int Destroy();

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int Count(out int count);

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int Adapters(IntPtr data, int bytes);

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int Displays(int adapter, out int count, out IntPtr data, int force);

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int ReadEdid(int adapter, int display, ref Edid data);

	[DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
	private static extern IntPtr LoadLibrary(string path);

	[DllImport("kernel32.dll", CharSet = CharSet.Ansi)]
	private static extern IntPtr GetProcAddress(IntPtr library, string name);

	[DllImport("kernel32.dll")]
	private static extern bool FreeLibrary(IntPtr library);

	private static T Function<T>(IntPtr library, string name) where T : class
	{
		IntPtr procAddress = GetProcAddress(library, name);
		if (procAddress == IntPtr.Zero)
		{
			throw new Exception("Função AMD indisponível: " + name);
		}
		return Marshal.GetDelegateForFunctionPointer(procAddress, typeof(T)) as T;
	}

	private static void Ok(int status)
	{
		if (status != 0)
		{
			throw new Exception("Leitura AMD recusada (código " + status + ").");
		}
	}

	private static Edid Read(ReadEdid read, int adapter, int display, int index)
	{
		Edid data = new Edid
		{
			size = Marshal.SizeOf(typeof(Edid)),
			index = index,
			bytes = new byte[256],
			reserved = new int[4]
		};
		Ok(read(adapter, display, ref data));
		return data;
	}

	internal static bool SameBase(byte[] data, byte[] original)
	{
		if (data == null || original == null || data.Length < 128 || original.Length < 128)
		{
			return false;
		}
		for (int i = 0; i < 128; i++)
		{
			if (data[i] != original[i])
			{
				return false;
			}
		}
		return true;
	}

	internal static byte[] Read(string device, int index, byte[] original)
	{
		if (index < 0 || index > 2)
		{
			throw new Exception("ADL não suporta a leitura deste índice de extensão.");
		}
		IntPtr intPtr = LoadLibrary(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "atiadlxx.dll"));
		if (intPtr == IntPtr.Zero)
		{
			throw new Exception("Driver AMD ADL não disponível.");
		}
		List<IntPtr> allocations = new List<IntPtr>();
		Allocate allocate = (int bytes) =>
		{
			if (bytes > 0 && bytes <= 16777216)
			{
				try
				{
					IntPtr intPtr3 = Marshal.AllocHGlobal(bytes);
					lock (allocations)
					{
						allocations.Add(intPtr3);
					}
					return intPtr3;
				}
				catch
				{
					return IntPtr.Zero;
				}
			}
			return IntPtr.Zero;
		};
		Destroy destroy = null;
		bool flag = false;
		IntPtr intPtr2 = IntPtr.Zero;
		try
		{
			Create create = Function<Create>(intPtr, "ADL_Main_Control_Create");
			destroy = Function<Destroy>(intPtr, "ADL_Main_Control_Destroy");
			Count count = Function<Count>(intPtr, "ADL_Adapter_NumberOfAdapters_Get");
			Adapters adapters = Function<Adapters>(intPtr, "ADL_Adapter_AdapterInfo_Get");
			Displays displays = Function<Displays>(intPtr, "ADL_Display_DisplayInfo_Get");
			ReadEdid read = Function<ReadEdid>(intPtr, "ADL_Display_EdidData_Get");
			Ok(create(allocate, 1));
			flag = true;
			Ok(count(out var count2));
			if (count2 < 1 || count2 > 128)
			{
				throw new Exception("Nenhum adaptador AMD disponível.");
			}
			int num = Marshal.SizeOf(typeof(Adapter));
			intPtr2 = Marshal.AllocHGlobal(count2 * num);
			for (int num2 = 0; num2 < count2; num2++)
			{
				Marshal.StructureToPtr(new Adapter
				{
					size = num
				}, IntPtr.Add(intPtr2, num2 * num), fDeleteOld: false);
			}
			Ok(adapters(intPtr2, count2 * num));
			byte[] array = null;
			HashSet<string> hashSet = new HashSet<string>();
			for (int num2 = 0; num2 < count2; num2++)
			{
				Adapter adapter = (Adapter)Marshal.PtrToStructure(IntPtr.Add(intPtr2, num2 * num), typeof(Adapter));
				if (adapter.present != 1 || !string.Equals(adapter.display, device, StringComparison.OrdinalIgnoreCase))
				{
					continue;
				}
				Ok(displays(adapter.index, out var count3, out var data, 0));
				if (count3 < 0 || count3 > 128 || (count3 > 0 && data == IntPtr.Zero))
				{
					throw new Exception("Lista de monitores AMD inválida.");
				}
				for (int num3 = 0; num3 < count3; num3++)
				{
					Display display = (Display)Marshal.PtrToStructure(IntPtr.Add(data, num3 * Marshal.SizeOf(typeof(Display))), typeof(Display));
					if ((display.value & display.mask & 1) == 0)
					{
						continue;
					}
					string item = adapter.index + ":" + display.Logical;
					if (!hashSet.Add(item))
					{
						continue;
					}
					Edid edid = Read(read, adapter.index, display.Logical, 0);
					if (edid.length >= 128 && SameBase(edid.bytes, original))
					{
						if (array != null)
						{
							throw new Exception("Mais de um monitor AMD corresponde ao EDID. Use apenas um monitor para cadastrar este modo.");
						}
						Edid edid2 = ((index == 0) ? edid : Read(read, adapter.index, display.Logical, index));
						if (edid2.length < 128)
						{
							throw new Exception("Extensão EDID AMD incompleta.");
						}
						array = new byte[128];
						Array.Copy(edid2.bytes, array, 128);
						LamionEdid.Check(array);
					}
				}
			}
			if (array == null)
			{
				throw new Exception("O monitor selecionado não foi localizado na leitura AMD ADL.");
			}
			return array;
		}
		finally
		{
			try
			{
				if (flag)
				{
					destroy?.Invoke();
				}
			}
			finally
			{
				if (intPtr2 != IntPtr.Zero)
				{
					Marshal.FreeHGlobal(intPtr2);
				}
				lock (allocations)
				{
					foreach (IntPtr item2 in allocations)
					{
						Marshal.FreeHGlobal(item2);
					}
				}
				GC.KeepAlive(allocate);
				FreeLibrary(intPtr);
			}
		}
	}
}
