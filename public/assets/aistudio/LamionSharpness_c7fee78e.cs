using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal sealed class LamionSharpness : IDisposable
{
	private struct Point
	{
		public int x;

		public int y;
	}

	[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
	private struct Physical
	{
		public IntPtr handle;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
		public string name;
	}

	internal sealed class State
	{
		public bool supported;

		public uint current;

		public uint maximum;

		public string message;
	}

	private readonly Dictionary<string, uint> originals = new Dictionary<string, uint>();

	[DllImport("user32.dll")]
	private static extern IntPtr MonitorFromPoint(Point point, uint flags);

	[DllImport("dxva2.dll", SetLastError = true)]
	private static extern bool GetNumberOfPhysicalMonitorsFromHMONITOR(IntPtr monitor, out uint count);

	[DllImport("dxva2.dll", CharSet = CharSet.Unicode, SetLastError = true)]
	private static extern bool GetPhysicalMonitorsFromHMONITOR(IntPtr monitor, uint count, [Out] Physical[] monitors);

	[DllImport("dxva2.dll")]
	private static extern bool DestroyPhysicalMonitors(uint count, Physical[] monitors);

	[DllImport("dxva2.dll", SetLastError = true)]
	private static extern bool GetVCPFeatureAndVCPFeatureReply(IntPtr monitor, byte code, out int type, out uint current, out uint maximum);

	[DllImport("dxva2.dll", SetLastError = true)]
	private static extern bool SetVCPFeature(IntPtr monitor, byte code, uint value);

	private static T WithMonitor<T>(string device, Func<IntPtr, T> action)
	{
		Screen screen = null;
		Screen[] allScreens = Screen.AllScreens;
		foreach (Screen screen2 in allScreens)
		{
			if (screen2.DeviceName == device)
			{
				screen = screen2;
			}
		}
		if (screen == null)
		{
			throw new Exception("Monitor não encontrado.");
		}
		IntPtr intPtr = MonitorFromPoint(new Point
		{
			x = screen.Bounds.Left + screen.Bounds.Width / 2,
			y = screen.Bounds.Top + screen.Bounds.Height / 2
		}, 0u);
		if (intPtr == IntPtr.Zero || !GetNumberOfPhysicalMonitorsFromHMONITOR(intPtr, out var count) || count != 1)
		{
			throw new Exception("Nitidez indisponível: o monitor precisa oferecer DDC/CI e uma conexão direta.");
		}
		Physical[] array = new Physical[1];
		if (!GetPhysicalMonitorsFromHMONITOR(intPtr, 1u, array))
		{
			throw new Exception("Não foi possível acessar o controle DDC/CI do monitor.");
		}
		try
		{
			return action(array[0].handle);
		}
		finally
		{
			DestroyPhysicalMonitors(1u, array);
		}
	}

	private static State Read(IntPtr monitor)
	{
		if (!GetVCPFeatureAndVCPFeatureReply(monitor, 135, out var type, out var current, out var maximum) || type != 1 || maximum == 0 || maximum > 65535 || current > maximum)
		{
			throw new Exception("Este monitor não disponibiliza nitidez por DDC/CI. Confira se DDC/CI está ativado no menu do monitor.");
		}
		State state = new State();
		state.supported = true;
		state.current = current;
		state.maximum = maximum;
		state.message = "Controle de nitidez do monitor (DDC/CI).";
		return state;
	}

	internal State Probe(string device)
	{
		try
		{
			return WithMonitor(device, Read);
		}
		catch (Exception ex)
		{
			State state = new State();
			state.supported = false;
			state.message = ex.Message;
			return state;
		}
	}

	internal void Apply(string device, int value)
	{
		WithMonitor(device, (IntPtr monitor) =>
		{
			State state = Read(monitor);
			if (value < 0 || value > state.maximum)
			{
				throw new Exception("Nitidez fora do intervalo informado pelo monitor.");
			}
			if (!originals.ContainsKey(device))
			{
				originals.Add(device, state.current);
			}
			if (!SetVCPFeature(monitor, 135, (uint)value))
			{
				throw new Exception("O monitor recusou a nitidez solicitada.");
			}
			State state2 = Read(monitor);
			if (state2.current != value)
			{
				throw new Exception("O monitor não confirmou a nitidez solicitada.");
			}
			return true;
		});
	}

	internal void Restore(string device)
	{
		if (!originals.TryGetValue(device, out var original))
		{
			return;
		}
		WithMonitor(device, (IntPtr monitor) =>
		{
			if (!SetVCPFeature(monitor, 135, original))
			{
				throw new Exception("Não foi possível restaurar a nitidez anterior.");
			}
			return true;
		});
		originals.Remove(device);
	}

	public void Dispose()
	{
		foreach (string item in new List<string>(originals.Keys))
		{
			try
			{
				Restore(item);
			}
			catch
			{
			}
		}
	}
}
