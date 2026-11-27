using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal sealed class LamionDisplay : IDisposable
{
	[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
	internal struct Mode
	{
		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
		public string device;

		public short spec;

		public short driver;

		public short size;

		public short extra;

		public int fields;

		public int x;

		public int y;

		public int orientation;

		public int fixedOutput;

		public short color;

		public short duplex;

		public short yres;

		public short tt;

		public short collate;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
		public string form;

		public short logPixels;

		public int bpp;

		public int width;

		public int height;

		public int flags;

		public int hz;

		public int icmMethod;

		public int icmIntent;

		public int media;

		public int dither;

		public int reserved1;

		public int reserved2;

		public int panningWidth;

		public int panningHeight;
	}

	internal struct Matrix
	{
		[MarshalAs(UnmanagedType.ByValArray, SizeConst = 25)]
		public float[] values;
	}

	private readonly LamionSharpness sharpness = new LamionSharpness();

	private readonly Dictionary<string, LamionSharpness.State> sharpnessStates = new Dictionary<string, LamionSharpness.State>();

	private readonly Action<object> send;

	private readonly Dictionary<string, ushort[]> originals = new Dictionary<string, ushort[]>();

	private bool mag;

	private bool changedColor;

	private Matrix originalMatrix;

	private string pendingDevice;

	private Mode pendingOriginal;

	private Mode pendingTarget;

	private Timer timer;

	private DateTime deadline;

	[DllImport("user32.dll", CharSet = CharSet.Unicode)]
	private static extern bool EnumDisplaySettings(string device, int mode, ref Mode data);

	[DllImport("user32.dll", CharSet = CharSet.Unicode)]
	private static extern int ChangeDisplaySettingsEx(string device, ref Mode mode, IntPtr hwnd, int flags, IntPtr param);

	[DllImport("gdi32.dll", CharSet = CharSet.Unicode)]
	private static extern IntPtr CreateDC(string driver, string device, string output, IntPtr init);

	[DllImport("gdi32.dll")]
	private static extern bool DeleteDC(IntPtr dc);

	[DllImport("gdi32.dll")]
	private static extern bool GetDeviceGammaRamp(IntPtr dc, [Out] ushort[] ramp);

	[DllImport("gdi32.dll")]
	private static extern bool SetDeviceGammaRamp(IntPtr dc, ushort[] ramp);

	[DllImport("Magnification.dll")]
	private static extern bool MagInitialize();

	[DllImport("Magnification.dll")]
	private static extern bool MagUninitialize();

	[DllImport("Magnification.dll")]
	private static extern bool MagGetFullscreenColorEffect(ref Matrix matrix);

	[DllImport("Magnification.dll")]
	private static extern bool MagSetFullscreenColorEffect(ref Matrix matrix);

	internal LamionDisplay(Action<object> callback)
	{
		send = callback;
	}

	private static Mode NewMode()
	{
		return new Mode
		{
			size = (short)Marshal.SizeOf(typeof(Mode))
		};
	}

	private static Mode Current(string device)
	{
		Mode data = NewMode();
		if (!EnumDisplaySettings(device, -1, ref data))
		{
			throw new Exception("Não foi possível ler o monitor.");
		}
		return data;
	}

	private static double Number(Dictionary<string, object> data, string key, double fallback, double min, double max)
	{
		if (!data.TryGetValue(key, out var value))
		{
			return fallback;
		}
		double num;
		try
		{
			num = Convert.ToDouble(value, CultureInfo.InvariantCulture);
		}
		catch
		{
			throw new Exception("Valor inválido: " + key);
		}
		if (double.IsNaN(num) || double.IsInfinity(num) || num < min || num > max)
		{
			throw new Exception("Valor fora do intervalo: " + key);
		}
		return num;
	}

	private static string Device(Dictionary<string, object> data)
	{
		string text = (data.TryGetValue("device", out var value) ? Convert.ToString(value) : Screen.PrimaryScreen.DeviceName);
		Screen[] allScreens = Screen.AllScreens;
		foreach (Screen screen in allScreens)
		{
			if (screen.DeviceName == text)
			{
				return text;
			}
		}
		throw new Exception("Monitor não encontrado. Atualize a lista.");
	}

	internal static Matrix BuildMatrix(double saturation, double brightness, double contrast, double temperature)
	{
		float num = (float)(saturation / 100.0);
		float num2 = (float)(contrast / 100.0);
		float num3 = (float)(brightness / 100.0 - 1.0);
		float num4 = (float)(temperature / 100.0);
		float[] array = new float[3] { 0.2126f, 0.7152f, 0.0722f };
		float[] array2 = new float[25];
		for (int i = 0; i < 3; i++)
		{
			for (int j = 0; j < 3; j++)
			{
				array2[i * 5 + j] = (array[i] * (1f - num) + ((i == j) ? num : 0f)) * num2 * j switch
				{
					2 => 1f - num4, 
					0 => 1f + num4, 
					_ => 1f, 
				};
			}
		}
		array2[18] = (array2[24] = 1f);
		for (int k = 0; k < 3; k++)
		{
			array2[20 + k] = 0.5f * (1f - num2) + num3;
		}
		return new Matrix
		{
			values = array2
		};
	}

	internal static ushort[] BuildRamp(ushort[] original, double gamma)
	{
		ushort[] array = new ushort[768];
		for (int i = 0; i < 3; i++)
		{
			for (int j = 0; j < 256; j++)
			{
				double num = Math.Pow((double)j / 255.0, 1.0 / gamma) * 255.0;
				int num2 = (int)Math.Floor(num);
				int num3 = Math.Min(255, num2 + 1);
				array[i * 256 + j] = (ushort)Math.Round((double)(int)original[i * 256 + num2] * (1.0 - (num - (double)num2)) + (double)(int)original[i * 256 + num3] * (num - (double)num2));
			}
		}
		return array;
	}

	internal void Status(string message)
	{
		List<object> list = new List<object>();
		Screen[] allScreens = Screen.AllScreens;
		foreach (Screen screen in allScreens)
		{
			Mode mode = Current(screen.DeviceName);
			List<object> list2 = new List<object>();
			HashSet<string> hashSet = new HashSet<string>();
			for (int j = 0; j < 3000; j++)
			{
				Mode data = NewMode();
				if (!EnumDisplaySettings(screen.DeviceName, j, ref data))
				{
					break;
				}
				if (data.bpp >= 24 && data.hz >= 20)
				{
					string item = data.width + "x" + data.height + "@" + data.hz;
					if (hashSet.Add(item))
					{
						list2.Add(new { data.width, data.height, data.hz });
					}
				}
			}
			if (!sharpnessStates.TryGetValue(screen.DeviceName, out var value))
			{
				value = sharpness.Probe(screen.DeviceName);
				sharpnessStates[screen.DeviceName] = value;
			}
			string gpuVendor = LamionGpu.Detect(screen.DeviceName, out var name);
			list.Add(new
			{
				sharpness = value,
				gpuName = name,
				gpuVendor = gpuVendor,
				id = screen.DeviceName,
				name = (screen.Primary ? "Principal · " : "") + screen.DeviceName,
				width = mode.width,
				height = mode.height,
				hz = mode.hz,
				modes = list2
			});
		}
		send(new
		{
			type = "lamion-display-state",
			monitors = list,
			message = message,
			pending = (pendingDevice != null),
			remaining = ((pendingDevice != null) ? Math.Max(0, (int)Math.Ceiling((deadline - DateTime.UtcNow).TotalSeconds)) : 0),
			cru = File.Exists(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "tools", "cru", "CRU.exe"))
		});
	}

	internal static bool TryChooseMode(Mode current, IEnumerable<Mode> modes, int width, int height, int hz, out Mode target)
	{
		target = default;
		int num = -1;
		foreach (Mode mode in modes)
		{
			if (mode.width == width && mode.height == height && mode.hz == hz && mode.bpp >= 24)
			{
				int num2 = ((mode.bpp == current.bpp) ? 4 : 0) + ((mode.flags == current.flags) ? 2 : 0);
				if (num2 > num)
				{
					num = num2;
					target = mode;
				}
			}
		}
		return num >= 0;
	}

	private static List<Mode> ReadModes(string device)
	{
		List<Mode> list = new List<Mode>();
		for (int i = 0; i < 3000; i++)
		{
			Mode data = NewMode();
			if (!EnumDisplaySettings(device, i, ref data))
			{
				break;
			}
			list.Add(data);
		}
		return list;
	}

	internal void Command(Dictionary<string, object> data)
	{
		try
		{
			string text = (data.TryGetValue("action", out var value) ? Convert.ToString(value) : "status");
			switch (text)
			{
			case "status":
				Status("");
				break;
			default:
				if (!(text == "reset-sharpness"))
				{
					switch (text)
					{
					case "colors":
					{
						string device = Device(data);
						double gamma = Number(data, "gamma", 1.0, 0.7, 1.5);
						double saturation = Number(data, "saturation", 100.0, 0.0, 200.0);
						double brightness = Number(data, "brightness", 100.0, 80.0, 120.0);
						double contrast = Number(data, "contrast", 100.0, 80.0, 120.0);
						double temperature = Number(data, "temperature", 0.0, -30.0, 30.0);
						if (!mag)
						{
							if (!MagInitialize())
							{
								throw new Exception("Correção de cor indisponível nesta sessão do Windows.");
							}
							mag = true;
							originalMatrix = new Matrix
							{
								values = new float[25]
							};
							if (!MagGetFullscreenColorEffect(ref originalMatrix))
							{
								MagUninitialize();
								mag = false;
								throw new Exception("Não foi possível preservar o perfil de cor atual.");
							}
						}
						IntPtr intPtr = CreateDC("DISPLAY", device, null, IntPtr.Zero);
						if (intPtr == IntPtr.Zero)
						{
							throw new Exception("Não foi possível acessar o monitor.");
						}
						try
						{
							if (!originals.ContainsKey(device))
							{
								ushort[] array = new ushort[768];
								if (!GetDeviceGammaRamp(intPtr, array))
								{
									throw new Exception("O driver não disponibiliza a curva gamma deste monitor.");
								}
								originals.Add(device, array);
							}
							Matrix matrix = BuildMatrix(saturation, brightness, contrast, temperature);
							if (!SetDeviceGammaRamp(intPtr, BuildRamp(originals[device], gamma)))
							{
								throw new Exception("O driver recusou o ajuste gamma. Verifique HDR e a calibração do monitor.");
							}
							if (!MagSetFullscreenColorEffect(ref matrix))
							{
								SetDeviceGammaRamp(intPtr, originals[device]);
								throw new Exception("O Windows recusou o filtro de cores.");
							}
							changedColor = true;
						}
						finally
						{
							DeleteDC(intPtr);
						}
						Status("Ajustes enviados ao Windows. Gamma depende do driver; HDR e jogos em tela cheia podem substituir o efeito.");
						break;
					}
					case "reset-colors":
						RestoreColors();
						Status("Perfil de cor anterior restaurado.");
						break;
					default:
						if (!(text == "restore-modes"))
						{
							switch (text)
							{
							case "test-mode":
							{
								if (pendingDevice != null)
								{
									throw new Exception("Confirme ou reverta o teste atual primeiro.");
								}
								string device = Device(data);
								Mode current = Current(device);
								int num = (int)Number(data, "width", 0.0, 320.0, 16384.0);
								int num2 = (int)Number(data, "height", 0.0, 200.0, 16384.0);
								int num3 = (int)Number(data, "hz", 0.0, 20.0, 1000.0);
								if (!TryChooseMode(current, ReadModes(device), num, num2, num3, out var target))
								{
									send(new
									{
										type = "lamion-display-error",
										code = "mode-not-registered",
										message = num + " × " + num2 + " a " + num3 + " Hz ainda não está disponível no driver. Use Criar resolução no painel, reinicie o driver e clique em Atualizar modos."
									});
									break;
								}
								target.fields = 8126464;
								int num4 = ChangeDisplaySettingsEx(device, ref target, IntPtr.Zero, 2, IntPtr.Zero);
								if (num4 != 0)
								{
									throw new Exception((num4 == -2) ? "O driver recusou este modo registrado. Confira o monitor selecionado e a compatibilidade; atualize os modos após reiniciar o driver." : ("O Windows recusou o teste de resolução (código " + num4 + "). Nenhuma alteração foi aplicada."));
								}
								pendingDevice = device;
								pendingOriginal = current;
								pendingTarget = target;
								deadline = DateTime.UtcNow.AddSeconds(15.0);
								timer = new Timer();
								timer.Interval = 1000;
								timer.Tick += (object s, EventArgs e) =>
								{
									if (DateTime.UtcNow >= deadline)
									{
										Revert();
										Status("Teste revertido automaticamente.");
									}
									else
									{
										send(new
										{
											type = "lamion-display-countdown",
											pending = true,
											remaining = Math.Max(0, (int)Math.Ceiling((deadline - DateTime.UtcNow).TotalSeconds))
										});
									}
								};
								timer.Start();
								if (ChangeDisplaySettingsEx(device, ref target, IntPtr.Zero, 4, IntPtr.Zero) != 0)
								{
									Revert();
									throw new Exception("Não foi possível aplicar o teste de resolução.");
								}
								Status("Confirme em até 15 segundos ou a resolução anterior será restaurada.");
								break;
							}
							case "keep-mode":
								if (pendingDevice == null)
								{
									throw new Exception("Não há teste pendente.");
								}
								if (ChangeDisplaySettingsEx(pendingDevice, ref pendingTarget, IntPtr.Zero, 1, IntPtr.Zero) != 0)
								{
									Revert();
									throw new Exception("O driver não salvou o modo. A resolução anterior foi restaurada.");
								}
								ClearTimer();
								pendingDevice = null;
								Status("Resolução confirmada.");
								break;
							case "revert-mode":
								Revert();
								Status("Resolução anterior restaurada.");
								break;
							default:
								if (!(text == "restart-driver"))
								{
									throw new Exception("Ação Display inválida.");
								}
								goto case "open-cru";
							case "open-cru":
							{
								string text2 = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "tools", "cru", (text == "open-cru") ? "CRU.exe" : "restart64.exe");
								if (!File.Exists(text2))
								{
									throw new Exception("CRU não encontrado. Extraia o pacote completo.");
								}
								ProcessStartInfo processStartInfo = new ProcessStartInfo(text2);
								processStartInfo.UseShellExecute = true;
								processStartInfo.Arguments = ((text == "restart-driver") ? "/q" : "");
								Process.Start(processStartInfo);
								Status((text == "open-cru") ? "Editor avançado aberto." : "Reinício solicitado. Aguarde a imagem voltar e clique em Atualizar modos.");
								break;
							}
							}
							break;
						}
						goto case "create-mode";
					case "create-mode":
					{
						if (pendingDevice != null)
						{
							throw new Exception("Confirme ou reverta o teste atual primeiro.");
						}
						string device = Device(data);
						int num = (int)Number(data, "width", 1920.0, 320.0, 4095.0);
						int num2 = (int)Number(data, "height", 1080.0, 200.0, 4095.0);
						int num3 = (int)Number(data, "hz", 60.0, 20.0, 1000.0);
						string text3 = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "tools", "LamionDisplaySetup.exe");
						if (!File.Exists(text3))
						{
							throw new Exception("Extraia o pacote atualizado completo.");
						}
						ProcessStartInfo processStartInfo2 = new ProcessStartInfo(text3);
						processStartInfo2.UseShellExecute = true;
						processStartInfo2.Verb = "runas";
						processStartInfo2.Arguments = ((text == "create-mode") ? "create" : "restore") + " \"" + device + "\" " + num + " " + num2 + " " + num3;
						ProcessStartInfo startInfo = processStartInfo2;
						using (Process process = Process.Start(startInfo))
						{
							process.WaitForExit();
							if (process.ExitCode != 0)
							{
								throw new Exception("Operação não concluída. Confira a mensagem do configurador Display.");
							}
						}
						Status((text == "create-mode") ? "Resolução cadastrada no monitor. Clique em Reiniciar driver e depois Atualizar modos para testar." : "Configuração anterior restaurada. Reinicie o driver para recarregar os modos.");
						break;
					}
					}
					break;
				}
				goto case "sharpness-status";
			case "sharpness-status":
			case "sharpness":
			{
				string device = Device(data);
				if (text == "sharpness")
				{
					sharpness.Apply(device, (int)Number(data, "value", -1.0, 0.0, 65535.0));
				}
				if (text == "reset-sharpness")
				{
					sharpness.Restore(device);
				}
				sharpnessStates[device] = sharpness.Probe(device);
				LamionDisplay lamionDisplay = this;
				string message;
				if (text == "sharpness")
				{
					message = "Nitidez confirmada pelo monitor. Será restaurada ao fechar o Lâmion.";
				}
				else
				{
					message = ((text == "reset-sharpness") ? "Nitidez anterior restaurada." : "");
				}
				lamionDisplay.Status(message);
				break;
			}
			}
		}
		catch (Exception ex)
		{
			send(new
			{
				type = "lamion-display-error",
				message = ex.Message
			});
		}
	}

	private void ClearTimer()
	{
		if (timer != null)
		{
			timer.Stop();
			timer.Dispose();
			timer = null;
		}
	}

	private void Revert()
	{
		ClearTimer();
		if (pendingDevice != null)
		{
			int num = ChangeDisplaySettingsEx(pendingDevice, ref pendingOriginal, IntPtr.Zero, 0, IntPtr.Zero);
			pendingDevice = null;
			if (num != 0)
			{
				throw new Exception("O Windows não conseguiu restaurar o modo anterior. Abra as Configurações de Tela do Windows.");
			}
		}
	}

	private void RestoreColors()
	{
		foreach (KeyValuePair<string, ushort[]> original in originals)
		{
			IntPtr intPtr = CreateDC("DISPLAY", original.Key, null, IntPtr.Zero);
			if (intPtr != IntPtr.Zero)
			{
				SetDeviceGammaRamp(intPtr, original.Value);
				DeleteDC(intPtr);
			}
		}
		if (mag && changedColor)
		{
			MagSetFullscreenColorEffect(ref originalMatrix);
		}
		changedColor = false;
		originals.Clear();
	}

	public void Dispose()
	{
		sharpness.Dispose();
		try
		{
			Revert();
		}
		catch
		{
		}
		try
		{
			RestoreColors();
		}
		catch
		{
		}
		if (mag)
		{
			MagUninitialize();
			mag = false;
		}
	}
}
