using System;
using System.Collections.Generic;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using VnFPS;

internal class FpsBridge
{
	private static readonly object Gate = new object();

	private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

	private static FiveMCounter Counter;

	private static string Status = "Desconectado.";

	private static FpsRange Range;

	private static void Emit()
	{
		Console.WriteLine(Json.Serialize(new
		{
			type = "frame-fps-state",
			connected = (Counter != null),
			running = (Counter != null && Counter.Running),
			value = ((Counter == null) ? 0 : Counter.DisplayedValue),
			status = Status,
			module = ((FiveMCounter.SelectedDllReport == null) ? null : FiveMCounter.SelectedDllReport.Display()),
			minimum = ((Range != null) ? Range.EffectiveMinimum : 0),
			maximum = ((Range != null) ? Range.EffectiveMaximum : 0)
		}));
		Console.Out.Flush();
	}

	private static void Detach()
	{
		if (Counter != null)
		{
			Counter.Dispose();
		}
		Counter = null;
		Range = null;
	}

	private static int Main(string[] args)
	{
		Console.OutputEncoding = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);
		if (args.Length > 0 && args[0] == "--self-test")
		{
			try
			{
				FpsRange.Create(9000, 10000, 2);
				return 1;
			}
			catch (ArgumentException)
			{
			}
			FpsRange fpsRange = FpsRange.Create(600, 800, 2);
			if (fpsRange.EffectiveMinimum != 1200 || fpsRange.EffectiveMaximum != 1600)
			{
				return 2;
			}
			for (int i = 0; i < 100; i++)
			{
				int num = fpsRange.Next(new Random(i));
				if (num < 1200 || num > 1600)
				{
					return 3;
				}
			}
			Console.WriteLine("PASS: range validation and multiplier");
			return 0;
		}
		if (args.Length == 2 && args[0] == "--inspect-dll")
		{
			CounterDllReport counterDllReport = CounterDll.Analyze(args[1]);
			Console.WriteLine(Json.Serialize(counterDllReport.Display()));
			return (!counterDllReport.Compatible) ? 2 : 0;
		}
		FiveMCounter.LoadSelectedDll();
		using (new Timer((object state) =>
		{
			lock (Gate)
			{
				if (Counter != null)
				{
					try
					{
						Counter.Update();
					}
					catch (Exception ex3)
					{
						Detach();
						Status = ex3.Message;
					}
					Emit();
				}
			}
		}, null, 100, 100))
		{
			string input;
			object gate = default;
			while ((input = Console.ReadLine()) != null)
			{
				bool lockTaken = false;
				try
				{
					Monitor.Enter(gate = Gate, ref lockTaken);
					try
					{
						Dictionary<string, object> dictionary = Json.Deserialize<Dictionary<string, object>>(input);
						switch (Convert.ToString(dictionary["action"]))
						{
						case "select-dll":
						{
							Detach();
							CounterDllReport counterDllReport3 = FiveMCounter.SelectDll(Convert.ToString(dictionary["path"]));
							Status = counterDllReport3.Message;
							break;
						}
						case "detect-dll":
						{
							Detach();
							CounterDllReport counterDllReport2 = FiveMCounter.SelectDll(FiveMCounter.FindRunningDll());
							Status = counterDllReport2.Message;
							break;
						}
						case "connect":
							if (Counter == null)
							{
								Counter = FiveMCounter.Attach();
							}
							Status = "Conectado ao FiveM (PID " + Counter.ProcessId + ").";
							break;
						case "apply":
						{
							if (Counter == null)
							{
								throw new InvalidOperationException("Conecte ao FiveM primeiro.");
							}
							FpsRange range = FpsRange.Create(Convert.ToInt32(dictionary["minimum"]), Convert.ToInt32(dictionary["maximum"]), Convert.ToInt32(dictionary["multiplier"]));
							Counter.Apply(range);
							Range = range;
							Status = "FPS simulado ativo.";
							break;
						}
						case "stop":
							if (Counter != null)
							{
								Counter.Stop();
							}
							Range = null;
							Status = "Parado.";
							break;
						case "disconnect":
							Detach();
							Status = "Desconectado.";
							break;
						case "status":
							break;
						default:
							throw new ArgumentException("Comando inválido.");
						}
					}
					catch (Exception ex2)
					{
						Status = ex2.Message;
					}
					Emit();
				}
				finally
				{
					if (lockTaken)
					{
						Monitor.Exit(gate);
					}
				}
			}
			bool lockTaken2 = false;
			try
			{
				Monitor.Enter(gate = Gate, ref lockTaken2);
				Detach();
			}
			finally
			{
				if (lockTaken2)
				{
					Monitor.Exit(gate);
				}
			}
		}
		return 0;
	}
}
