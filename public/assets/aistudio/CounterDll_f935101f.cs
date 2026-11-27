using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace VnFPS;

public static class CounterDll
{
	private sealed class Section
	{
		public long Rva;

		public long Size;

		public long Raw;

		public long RawSize;

		public uint Flags;
	}

	private sealed class Candidate
	{
		public long Counter;

		public long Signature;

		public string Bytes;
	}

	private static string Hex(byte[] b)
	{
		return BitConverter.ToString(b).Replace("-", "").ToLowerInvariant();
	}

	private static bool Range(long p, long length, long limit)
	{
		return p >= 0 && length >= 0 && p <= limit && length <= limit - p;
	}

	private static Section Virtual(List<Section> sections, long rva, int length)
	{
		return sections.Find((Section s) => rva >= s.Rva && Range(rva - s.Rva, length, s.Size));
	}

	private static int Raw(List<Section> sections, long rva, int length)
	{
		Section section = sections.Find((Section x) => rva >= x.Rva && Range(rva - x.Rva, length, x.RawSize));
		return (section == null) ? (-1) : checked((int)(section.Raw + rva - section.Rva));
	}

	private static bool Pattern(byte[] b, int p, byte opcode)
	{
		return b[p] == opcode && b[p + 1] == 137 && b[p + 2] == ((opcode == 72) ? 13 : 5) && b[p + 7] == 235 && b[p + 8] == 7 && b[p + 9] == opcode && b[p + 10] == 139 && b[p + 11] == ((opcode == 72) ? 13 : 5);
	}

	private static bool Layout(byte[] b, Section section, int p, long rva, long target, byte opcode)
	{
		if (p - 16 < section.Raw)
		{
			return false;
		}
		string text = ((opcode == 72) ? "48f7e1482bca48d1e94803ca48c1e909" : "49f7e04c2bc249d1e84c03c249c1e809");
		for (int i = 0; i < 16; i++)
		{
			if (b[p - 16 + i] != Convert.ToByte(text.Substring(i * 2, 2), 16))
			{
				return false;
			}
		}
		for (int j = Math.Max((int)section.Raw, p - 96); j + 7 <= p; j++)
		{
			if ((b[j] == 72 || b[j] == 76) && b[j + 1] == 137 && (b[j + 2] & 0xC7) == 5 && rva + j - p + 7 + BitConverter.ToInt32(b, j + 3) == target + 8)
			{
				return true;
			}
		}
		return false;
	}

	private static List<Candidate> Find(byte[] b, List<Section> sections, byte opcode, string text)
	{
		List<Candidate> list = new List<Candidate>();
		byte[] bytes = Encoding.ASCII.GetBytes(text + "\0");
		foreach (Section section3 in sections)
		{
			if ((section3.Flags & 0x20000000) == 0)
			{
				continue;
			}
			int num = checked((int)(section3.Raw + section3.RawSize));
			for (int i = (int)section3.Raw; i + 16 <= num; i++)
			{
				if (!Pattern(b, i, opcode))
				{
					continue;
				}
				long num2 = section3.Rva + i - section3.Raw;
				long num3 = num2 + 7 + BitConverter.ToInt32(b, i + 3);
				long num4 = num2 + 16 + BitConverter.ToInt32(b, i + 12);
				Section section = Virtual(sections, num3, 32);
				if (num3 != num4 || num3 % 8 != 0 || section == null || (section.Flags & 0x80000000u) == 0 || (section.Flags & 0x20000000) != 0 || !Layout(b, section3, i, num2, num3, opcode))
				{
					continue;
				}
				int num5 = -1;
				for (int j = i + 16; j + 7 <= Math.Min(num, i + 112); j++)
				{
					if (b[j] != 72 || b[j + 1] != 141 || (b[j + 2] & 0xC7) != 5)
					{
						continue;
					}
					long rva = num2 + j - i + 7 + BitConverter.ToInt32(b, j + 3);
					int num6 = Raw(sections, rva, bytes.Length);
					Section section2 = Virtual(sections, rva, bytes.Length);
					if (num6 < 0 || section2 == null || (section2.Flags & 0x20000000) != 0 || (section2.Flags & 0x80000000u) != 0)
					{
						continue;
					}
					bool flag = true;
					for (int k = 0; k < bytes.Length; k++)
					{
						if (b[num6 + k] != bytes[k])
						{
							flag = false;
							break;
						}
					}
					if (flag)
					{
						num5 = j + 7;
						break;
					}
				}
				if (num5 >= 0)
				{
					byte[] array = new byte[num5 - i + 16];
					Buffer.BlockCopy(b, i - 16, array, 0, array.Length);
					list.Add(new Candidate
					{
						Counter = num3,
						Signature = num2 - 16,
						Bytes = Hex(array)
					});
				}
			}
		}
		return list;
	}

	public static CounterDllReport Analyze(string path)
	{
		CounterDllReport counterDllReport = new CounterDllReport();
		counterDllReport.Name = Path.GetFileName(path);
		counterDllReport.Version = "Desconhecida";
		counterDllReport.Hash = "";
		counterDllReport.Message = "Não analisado.";
		CounterDllReport counterDllReport2 = counterDllReport;
		try
		{
			if (!string.Equals(counterDllReport2.Name, "conhost-v2.dll", StringComparison.OrdinalIgnoreCase))
			{
				throw new InvalidDataException("Selecione o arquivo conhost-v2.dll da sua instalação do FiveM.");
			}
			FileInfo fileInfo = new FileInfo(path);
			if (!fileInfo.Exists || fileInfo.Length < 512 || fileInfo.Length > 33554432)
			{
				throw new InvalidDataException("Arquivo ausente ou tamanho inválido (máximo 32 MB).");
			}
			byte[] array = File.ReadAllBytes(path);
			using (SHA256 sHA = SHA256.Create())
			{
				counterDllReport2.Hash = Hex(sHA.ComputeHash(array));
			}
			counterDllReport2.Version = FileVersionInfo.GetVersionInfo(path).FileVersion ?? "Sem versão";
			if (array[0] != 77 || array[1] != 90)
			{
				throw new InvalidDataException("O arquivo não é uma DLL válida.");
			}
			int num = BitConverter.ToInt32(array, 60);
			if (!Range(num, 24L, array.Length) || BitConverter.ToUInt32(array, num) != 17744 || BitConverter.ToUInt16(array, num + 4) != 34404 || (BitConverter.ToUInt16(array, num + 22) & 0x2000) == 0)
			{
				throw new InvalidDataException("É necessária uma DLL Windows x64 válida.");
			}
			int num2 = BitConverter.ToUInt16(array, num + 6);
			int num3 = num + 24;
			int num4 = BitConverter.ToUInt16(array, num + 20);
			if (num2 < 1 || num2 > 96 || num4 < 112 || !Range(num3, num4, array.Length) || BitConverter.ToUInt16(array, num3) != 523)
			{
				throw new InvalidDataException("Cabeçalho PE incompatível.");
			}
			counterDllReport2.ImageSize = checked((int)BitConverter.ToUInt32(array, num3 + 56));
			if (counterDllReport2.ImageSize < 4096 || counterDllReport2.ImageSize > 268435456)
			{
				throw new InvalidDataException("Imagem PE inválida.");
			}
			long num5 = (long)num3 + (long)num4;
			if (!Range(num5, num2 * 40, array.Length))
			{
				throw new InvalidDataException("Tabela de seções inválida.");
			}
			List<Section> list = new List<Section>();
			for (int i = 0; i < num2; i++)
			{
				int num6 = checked((int)num5 + i * 40);
				Section section = new Section();
				section.Rva = BitConverter.ToUInt32(array, num6 + 12);
				section.Size = Math.Max(BitConverter.ToUInt32(array, num6 + 8), BitConverter.ToUInt32(array, num6 + 16));
				section.RawSize = BitConverter.ToUInt32(array, num6 + 16);
				section.Raw = BitConverter.ToUInt32(array, num6 + 20);
				section.Flags = BitConverter.ToUInt32(array, num6 + 36);
				Section section2 = section;
				if (!Range(section2.Raw, section2.RawSize, array.Length) || !Range(section2.Rva, section2.Size, counterDllReport2.ImageSize))
				{
					throw new InvalidDataException("Seção PE fora dos limites.");
				}
				list.Add(section2);
			}
			List<Candidate> list2 = Find(array, list, 76, "%llufps");
			List<Candidate> list3 = Find(array, list, 72, "FPS: %llu");
			if (list2.Count != 1 || list3.Count != 1 || Math.Abs(list2[0].Counter - list3[0].Counter) < 32)
			{
				throw new InvalidDataException("Esta versão usa um layout diferente ou ambíguo. Copie o diagnóstico para análise de compatibilidade.");
			}
			counterDllReport2.Offsets = new long[2]
			{
				list2[0].Counter,
				list3[0].Counter
			};
			counterDllReport2.SignatureOffsets = new long[2]
			{
				list2[0].Signature,
				list3[0].Signature
			};
			counterDllReport2.Signatures = new string[2]
			{
				list2[0].Bytes,
				list3[0].Bytes
			};
			counterDllReport2.Compatible = true;
			counterDllReport2.Message = "Estrutura do contador reconhecida. Abra o FiveM, ative cl_drawfps true ou cl_drawperf true e clique em Conectar.";
		}
		catch (Exception ex)
		{
			counterDllReport2.Compatible = false;
			counterDllReport2.Message = ((ex is IOException || ex is UnauthorizedAccessException) ? "Não foi possível ler a DLL. Confira o arquivo e as permissões." : ex.Message);
		}
		return counterDllReport2;
	}
}
