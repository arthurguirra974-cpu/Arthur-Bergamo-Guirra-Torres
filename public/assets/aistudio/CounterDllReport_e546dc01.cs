namespace VnFPS;

public sealed class CounterDllReport
{
	public string Name;

	public string Version;

	public string Hash;

	public string Message;

	public bool Compatible;

	public int ImageSize;

	public long[] Offsets;

	public long[] SignatureOffsets;

	public string[] Signatures;

	public object Display()
	{
		return new
		{
			name = Name,
			version = Version,
			sha256 = Hash,
			compatible = Compatible,
			imageSize = ImageSize,
			message = Message,
			diagnostic = "LÂMION — COMPATIBILIDADE DO CONTADOR\r\nArquivo: " + Name + "\r\nVersão: " + Version + "\r\nSHA-256: " + Hash + "\r\nTamanho da imagem: " + ImageSize + "\r\nCompatível: " + (Compatible ? "SIM" : "NÃO") + "\r\nResultado: " + Message + "\r\nAnálise estática. A DLL não foi executada e nenhum arquivo do FiveM foi substituído.\r\nCompatibilidade estática não confirma acesso ao processo nem funcionamento no jogo."
		};
	}
}
