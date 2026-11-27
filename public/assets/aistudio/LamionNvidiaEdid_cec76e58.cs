using System;
using System.IO;
using System.Runtime.InteropServices;

internal static class LamionNvidiaEdid
{
	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate IntPtr Query(uint id);

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int Init();

	[UnmanagedFunctionPointer(CallingConvention.Cdecl, CharSet = CharSet.Ansi)]
	private delegate int DisplayId([MarshalAs(UnmanagedType.LPStr)] string name, out uint id);

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int Output(uint id, out IntPtr gpu, out uint output);

	private struct Edid
	{
		public uint version;

		[MarshalAs(UnmanagedType.ByValArray, SizeConst = 256)]
		public byte[] bytes;

		public uint size;

		public uint id;

		public uint offset;
	}

	[UnmanagedFunctionPointer(CallingConvention.Cdecl)]
	private delegate int GetEdid(IntPtr gpu, uint output, ref Edid edid);

	[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
	private static extern IntPtr LoadLibrary(string path);

	[DllImport("kernel32.dll", CharSet = CharSet.Ansi)]
	private static extern IntPtr GetProcAddress(IntPtr module, string name);

	[DllImport("kernel32.dll")]
	private static extern bool FreeLibrary(IntPtr module);

	private static T Function<T>(Query query, uint id) where T : class
	{
		IntPtr intPtr = query(id);
		if (intPtr == IntPtr.Zero)
		{
			throw new Exception("Função de leitura NVIDIA indisponível.");
		}
		return Marshal.GetDelegateForFunctionPointer(intPtr, typeof(T)) as T;
	}

	private static void Ok(int result)
	{
		if (result != 0)
		{
			throw new Exception("Leitura NVIDIA recusada (código " + result + ").");
		}
	}

	internal static byte[] Read(string device, int index, byte[] original)
	{
		IntPtr intPtr = LoadLibrary(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "nvapi64.dll"));
		if (intPtr == IntPtr.Zero)
		{
			throw new Exception("Driver NVIDIA não disponível para leitura EDID.");
		}
		Init init = null;
		bool flag = false;
		try
		{
			IntPtr procAddress = GetProcAddress(intPtr, "nvapi_QueryInterface");
			if (procAddress == IntPtr.Zero)
			{
				throw new Exception("NVAPI indisponível.");
			}
			Query query = (Query)Marshal.GetDelegateForFunctionPointer(procAddress, typeof(Query));
			Init init2 = Function<Init>(query, 22079528u);
			init = Function<Init>(query, 3526090110u);
			Ok(init2());
			flag = true;
			Ok(Function<DisplayId>(query, 2923786640u)(device, out var id));
			Ok(Function<Output>(query, 288072101u)(id, out var gpu, out var output));
			GetEdid getEdid = Function<GetEdid>(query, 936586857u);
			Edid edid = new Edid
			{
				version = (uint)(0x30000 | Marshal.SizeOf(typeof(Edid))),
				bytes = new byte[256]
			};
			Ok(getEdid(gpu, output, ref edid));
			if (edid.size < 128 || original == null || original.Length < 128)
			{
				throw new Exception("EDID NVIDIA incompleto.");
			}
			for (int i = 0; i < 128; i++)
			{
				if (edid.bytes[i] != original[i])
				{
					throw new Exception("EDID NVIDIA difere do monitor selecionado. Atualize os modos.");
				}
			}
			if (index < 0 || index > 3 || edid.size < (index + 1) * 128)
			{
				throw new Exception("Extensão não fornecida pelo driver NVIDIA.");
			}
			int num = index / 2 * 256;
			if (num != 0)
			{
				uint id2 = edid.id;
				edid = new Edid
				{
					version = (uint)(0x30000 | Marshal.SizeOf(typeof(Edid))),
					bytes = new byte[256],
					offset = (uint)num,
					id = id2
				};
				Ok(getEdid(gpu, output, ref edid));
			}
			byte[] array = new byte[128];
			Array.Copy(edid.bytes, index % 2 * 128, array, 0, 128);
			LamionEdid.Check(array);
			return array;
		}
		finally
		{
			if (flag)
			{
				init?.Invoke();
			}
			FreeLibrary(intPtr);
		}
	}
}
