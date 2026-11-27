using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.ExceptionServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Web.Script.Serialization;

namespace VnFPS;

public sealed class FiveMCounter : IDisposable
{
	private sealed class ModuleProfile
	{
		public readonly string Hash;

		public readonly int ImageSize;

		public readonly long[] Offsets;

		public readonly long[] SignatureOffsets;

		public readonly string[] Signatures;

		public ModuleProfile(string hash, long[] offsets, long[] signatureOffsets, string[] signatures, int imageSize = 0)
		{
			ImageSize = imageSize;
			Hash = hash;
			Offsets = offsets;
			SignatureOffsets = signatureOffsets;
			Signatures = signatures;
		}
	}

	private struct Counter(ulong value, long lastTick, uint samples)
	{
		public ulong Value = value;

		public long LastTick = lastTick;

		public uint Samples = samples;
	}

	private static class NativeMethods
	{
		[Flags]
		public enum ProcessAccess : uint
		{
			VmOperation = 8u,
			VmRead = 0x10u,
			VmWrite = 0x20u,
			QueryLimitedInformation = 0x1000u
		}

		[DllImport("kernel32.dll", SetLastError = true)]
		public static extern IntPtr OpenProcess(ProcessAccess access, bool inheritHandle, int processId);

		[DllImport("kernel32.dll", SetLastError = true)]
		public static extern bool ReadProcessMemory(IntPtr process, IntPtr address, byte[] buffer, UIntPtr size, out UIntPtr read);

		[DllImport("kernel32.dll", SetLastError = true)]
		public static extern bool WriteProcessMemory(IntPtr process, IntPtr address, byte[] buffer, UIntPtr size, out UIntPtr written);

		[DllImport("kernel32.dll")]
		public static extern bool CloseHandle(IntPtr handle);
	}

	private const string ModuleName = "conhost-v2.dll";

	private const int CounterSize = 32;

	private const int MinSamples = 45;

	private const long HoldTicks = 1000000000L;

	private static readonly ModuleProfile[] Profiles = new ModuleProfile[3]
	{
		new ModuleProfile("c08520b0c02c19154b9074fa858684f58850911051042a284bd6e10b32e8c9c6", new long[2] { 658480L, 659008L }, new long[2] { 253618L, 243914L }, new string[2] { "48890d872f0600eb07488b0d7e2f0600", "4c89055f530600eb074c8b0556530600498bd0488d0d4c" }),
		new ModuleProfile("76bf1e54e74c08624c62265e498fb8098bcf3f515d88c4c450375e0c740c3af7", new long[2] { 662608L, 663136L }, new long[2] { 253970L, 244154L }, new string[2] { "48890d473e0600eb07488b0d3e3e0600", "4c89058f620600eb074c8b0586620600498bd0488d0d7c630300" }),
		new ModuleProfile("1ea327f0079385db93d3e37cc7ff3028702143053a562739860ad6928d6817a0", new long[2] { 662608L, 663136L }, new long[2] { 253970L, 244154L }, new string[2] { "48890d473e0600eb07488b0d3e3e0600", "4c89058f620600eb074c8b0586620600498bd0488d0d7c630300" })
	};

	private readonly ModuleProfile _profile;

	private static ModuleProfile ImportedProfile;

	private static readonly TimeSpan RollInterval = TimeSpan.FromMilliseconds(450.0);

	private readonly Process _process;

	private readonly long _moduleBase;

	private readonly bool[] _overridden;

	private readonly Random _random = new Random();

	private IntPtr _handle;

	private FpsRange _range;

	private DateTime _nextRoll;

	private int _value;

	public static CounterDllReport SelectedDllReport { get; private set; }

	private static string SelectionFile => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lamion", "FrameGen", "dll-selection.json");

	private long[] CounterOffsets => _profile.Offsets;

	public bool Running { get; private set; }

	public int ProcessId => _process.Id;

	public ulong DisplayedValue { get; private set; }

	public static CounterDllReport SelectDll(string path, bool save = true)
	{
		CounterDllReport counterDllReport = (SelectedDllReport = CounterDll.Analyze(path));
		if (!counterDllReport.Compatible)
		{
			return counterDllReport;
		}
		ImportedProfile = new ModuleProfile(counterDllReport.Hash, counterDllReport.Offsets, counterDllReport.SignatureOffsets, counterDllReport.Signatures, counterDllReport.ImageSize);
		if (save)
		{
			Directory.CreateDirectory(Path.GetDirectoryName(SelectionFile));
			File.WriteAllText(SelectionFile, new JavaScriptSerializer().Serialize(new
			{
				path = Path.GetFullPath(path)
			}));
		}
		return counterDllReport;
	}

	public static void LoadSelectedDll()
	{
		try
		{
			if (File.Exists(SelectionFile) && new FileInfo(SelectionFile).Length <= 16384)
			{
				Dictionary<string, string> dictionary = new JavaScriptSerializer().Deserialize<Dictionary<string, string>>(File.ReadAllText(SelectionFile));
				if (dictionary.TryGetValue("path", out var value))
				{
					SelectDll(value, save: false);
				}
			}
		}
		catch
		{
			CounterDllReport counterDllReport = new CounterDllReport();
			counterDllReport.Name = "conhost-v2.dll";
			counterDllReport.Hash = "";
			counterDllReport.Version = "";
			counterDllReport.Message = "Selecione novamente a DLL do FiveM para analisar a compatibilidade.";
			SelectedDllReport = counterDllReport;
		}
	}

	public static string FindRunningDll()
	{
		List<string> list = new List<string>();
		Process[] processes = Process.GetProcesses();
		foreach (Process process in processes)
		{
			using (process)
			{
				try
				{
					if (!process.ProcessName.StartsWith("FiveM", StringComparison.OrdinalIgnoreCase) || process.ProcessName.IndexOf("GTAProcess", StringComparison.OrdinalIgnoreCase) < 0)
					{
						continue;
					}
					foreach (ProcessModule module in process.Modules)
					{
						if (string.Equals(module.ModuleName, "conhost-v2.dll", StringComparison.OrdinalIgnoreCase))
						{
							list.Add(module.FileName);
						}
					}
				}
				catch (Win32Exception)
				{
					throw new InvalidOperationException("Não foi possível ler os módulos do FiveM. Execute o painel com as mesmas permissões do jogo.");
				}
			}
		}
		if (list.Count != 1)
		{
			throw new InvalidOperationException((list.Count == 0) ? "Abra o FiveM e entre no servidor, ou selecione a DLL manualmente." : "Feche as instâncias extras do FiveM antes de detectar a DLL.");
		}
		return list[0];
	}

	private FiveMCounter(Process process, ProcessModule module, ModuleProfile profile)
	{
		_process = process;
		_moduleBase = module.BaseAddress.ToInt64();
		_profile = profile;
		_overridden = new bool[profile.Offsets.Length];
	}

	public static FiveMCounter Attach()
	{
		Process[] processes = Process.GetProcesses();
		Process[] array = processes.Where((Process p) => p.ProcessName.StartsWith("FiveM", StringComparison.OrdinalIgnoreCase) && p.ProcessName.IndexOf("GTAProcess", StringComparison.OrdinalIgnoreCase) >= 0).ToArray();
		foreach (Process item in processes.Except(array))
		{
			item.Dispose();
		}
		if (array.Length != 1)
		{
			Process[] array2 = array;
			foreach (Process current in array2)
			{
				current.Dispose();
			}
			throw new InvalidOperationException((array.Length == 0) ? "FiveM não encontrado." : "Mais de uma instância do FiveM aberta.");
		}
		Process process = array[0];
		FiveMCounter fiveMCounter = null;
		try
		{
			ProcessModule module = process.Modules.Cast<ProcessModule>().FirstOrDefault((ProcessModule m) => string.Equals(m.ModuleName, "conhost-v2.dll", StringComparison.OrdinalIgnoreCase));
			if (module == null)
			{
				throw new InvalidOperationException("conhost-v2.dll ainda não foi carregado.");
			}
			string moduleHash = Sha256(module.FileName);
			ModuleProfile moduleProfile = Profiles.FirstOrDefault((ModuleProfile p) => p.Hash == moduleHash);
			if (moduleProfile == null && ImportedProfile != null && ImportedProfile.Hash == moduleHash)
			{
				moduleProfile = ImportedProfile;
			}
			if (moduleProfile == null && ImportedProfile != null && ImportedProfile.Hash != moduleHash)
			{
				throw new NotSupportedException("A DLL selecionada é diferente da carregada no FiveM. Use Detectar DLL do FiveM ou selecione o arquivo da instalação em uso.");
			}
			if (moduleProfile == null)
			{
				throw new NotSupportedException("Esta DLL ainda não foi reconhecida. Use Selecionar DLL ou Detectar DLL do FiveM para analisar a versão deste PC.");
			}
			if (moduleProfile.ImageSize > 0 && moduleProfile.ImageSize != module.ModuleMemorySize)
			{
				throw new InvalidDataException("A DLL selecionada difere da imagem carregada no jogo.");
			}
			if (moduleProfile.Offsets.Any((long offset) => offset < 0 || offset + 32 > module.ModuleMemorySize))
			{
				throw new InvalidDataException("Tamanho inesperado do módulo do contador.");
			}
			fiveMCounter = new FiveMCounter(process, module, moduleProfile);
			fiveMCounter.Open();
			fiveMCounter.Validate();
			fiveMCounter.Update();
			return fiveMCounter;
		}
		catch
		{
			if (fiveMCounter != null)
			{
				fiveMCounter.Dispose();
			}
			else
			{
				process.Dispose();
			}
			throw;
		}
	}

	public void Apply(FpsRange range)
	{
		if (range == null)
		{
			throw new ArgumentNullException("range");
		}
		_range = range;
		_nextRoll = DateTime.MinValue;
		Running = true;
		try
		{
			if (Update() == 0)
			{
				throw new InvalidOperationException("Contador não encontrado. Use cl_drawfps true ou cl_drawperf true no F8.");
			}
		}
		catch
		{
			Stop();
			throw;
		}
	}

	public int Update()
	{
		if (_handle == IntPtr.Zero)
		{
			throw new ObjectDisposedException("FiveMCounter");
		}
		if (_process.HasExited)
		{
			throw new InvalidOperationException("O FiveM foi fechado.");
		}
		if (Running && DateTime.UtcNow >= _nextRoll)
		{
			_value = _range.Next(_random);
			_nextRoll = DateTime.UtcNow + RollInterval;
		}
		int num = 0;
		long num2 = -1L;
		ulong displayedValue = 0uL;
		for (int i = 0; i < CounterOffsets.Length; i++)
		{
			long num3 = CounterOffsets[i];
			Counter counter = ReadCounter(num3);
			if (counter.Samples <= 45 || counter.LastTick <= 0)
			{
				continue;
			}
			ulong num4 = counter.Value;
			if (Running)
			{
				_overridden[i] = true;
				Write(num3 + 8, BitConverter.GetBytes(checked(counter.LastTick + 1000000000)));
				Write(num3, BitConverter.GetBytes((ulong)_value));
				num4 = BitConverter.ToUInt64(Read(num3, 8), 0);
				if (num4 != (ulong)_value)
				{
					throw new InvalidDataException("Falha ao gravar o contador.");
				}
				num++;
			}
			if (counter.LastTick > num2)
			{
				num2 = counter.LastTick;
				displayedValue = num4;
			}
		}
		DisplayedValue = displayedValue;
		return num;
	}

	public void Stop()
	{
		Running = false;
		if (_handle == IntPtr.Zero || _process.HasExited)
		{
			return;
		}
		Exception ex = null;
		for (int i = 0; i < CounterOffsets.Length; i++)
		{
			if (_overridden[i])
			{
				try
				{
					Write(CounterOffsets[i] + 8, BitConverter.GetBytes(0L));
					_overridden[i] = false;
				}
				catch (Exception ex2)
				{
					ex = ex2;
				}
			}
		}
		if (ex != null)
		{
			ExceptionDispatchInfo.Capture(ex).Throw();
		}
	}

	public void Dispose()
	{
		try
		{
			Stop();
		}
		catch
		{
		}
		if (_handle != IntPtr.Zero)
		{
			NativeMethods.CloseHandle(_handle);
			_handle = IntPtr.Zero;
		}
		_process.Dispose();
	}

	private void Open()
	{
		_handle = NativeMethods.OpenProcess(NativeMethods.ProcessAccess.VmOperation | NativeMethods.ProcessAccess.VmRead | NativeMethods.ProcessAccess.VmWrite | NativeMethods.ProcessAccess.QueryLimitedInformation, inheritHandle: false, _process.Id);
		if (_handle == IntPtr.Zero)
		{
			throw new Win32Exception(Marshal.GetLastWin32Error());
		}
	}

	private void Validate()
	{
		for (int i = 0; i < _profile.Signatures.Length; i++)
		{
			ExpectBytes(_profile.SignatureOffsets[i], _profile.Signatures[i]);
		}
		long[] counterOffsets = CounterOffsets;
		foreach (long offset in counterOffsets)
		{
			Counter counter = ReadCounter(offset);
			if ((counter.Samples != 0 && counter.LastTick <= 0) || counter.Value > 1000000)
			{
				throw new InvalidDataException("Estado inesperado do contador.");
			}
		}
	}

	private void ExpectBytes(long offset, string hex)
	{
		if (ToHex(Read(offset, hex.Length / 2)) != hex)
		{
			throw new NotSupportedException("Versão do FiveM não suportada.");
		}
	}

	private Counter ReadCounter(long offset)
	{
		byte[] value = Read(offset, 32);
		return new Counter(BitConverter.ToUInt64(value, 0), BitConverter.ToInt64(value, 16), BitConverter.ToUInt32(value, 24));
	}

	private byte[] Read(long offset, int count)
	{
		byte[] array = new byte[count];
		if (!NativeMethods.ReadProcessMemory(_handle, new IntPtr(_moduleBase + offset), array, (UIntPtr)(ulong)count, out var read) || read.ToUInt64() != (ulong)count)
		{
			throw new Win32Exception(Marshal.GetLastWin32Error());
		}
		return array;
	}

	private void Write(long offset, byte[] data)
	{
		if (!NativeMethods.WriteProcessMemory(_handle, new IntPtr(_moduleBase + offset), data, (UIntPtr)(ulong)data.Length, out var written) || written.ToUInt64() != (ulong)data.Length)
		{
			throw new Win32Exception(Marshal.GetLastWin32Error());
		}
	}

	private static string Sha256(string path)
	{
		using FileStream inputStream = File.OpenRead(path);
		using SHA256 sHA = SHA256.Create();
		return ToHex(sHA.ComputeHash(inputStream));
	}

	private static string ToHex(byte[] bytes)
	{
		return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant();
	}
}
