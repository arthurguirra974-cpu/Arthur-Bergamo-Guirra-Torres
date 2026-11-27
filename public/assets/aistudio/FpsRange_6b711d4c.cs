using System;

namespace VnFPS;

public sealed class FpsRange
{
	public const int Limit = 10000;

	public static readonly int[] Multipliers = new int[5] { 1, 2, 4, 6, 10 };

	public int Minimum { get; private set; }

	public int Maximum { get; private set; }

	public int Multiplier { get; private set; }

	public int EffectiveMinimum => Minimum * Multiplier;

	public int EffectiveMaximum => Maximum * Multiplier;

	public static FpsRange Create(int minimum, int maximum, int multiplier)
	{
		if (Array.IndexOf(Multipliers, multiplier) < 0)
		{
			throw new ArgumentException("Multiplicador inválido.");
		}
		if (minimum < 1 || maximum > 10000 || minimum > maximum || (long)maximum * (long)multiplier > 10000)
		{
			throw new ArgumentException("Use uma faixa válida, com resultado de até 10.000 FPS.");
		}
		FpsRange fpsRange = new FpsRange();
		fpsRange.Minimum = minimum;
		fpsRange.Maximum = maximum;
		fpsRange.Multiplier = multiplier;
		return fpsRange;
	}

	public int Next(Random random)
	{
		return random.Next(Minimum, Maximum + 1) * Multiplier;
	}
}
