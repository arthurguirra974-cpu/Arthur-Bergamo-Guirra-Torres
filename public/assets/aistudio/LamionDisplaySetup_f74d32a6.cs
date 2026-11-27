using System;
using System.Windows.Forms;

internal static class LamionDisplaySetup
{
	[STAThread]
	private static int Main(string[] a)
	{
		try
		{
			if (a.Length != 5)
			{
				throw new Exception("Abra a aba Display do Lâmion.");
			}
			LamionEdid.Execute(a[0], a[1], int.Parse(a[2]), int.Parse(a[3]), int.Parse(a[4]));
			return 0;
		}
		catch (Exception ex)
		{
			MessageBox.Show(ex.Message, "Lâmion · Display", MessageBoxButtons.OK, MessageBoxIcon.Hand);
			return 1;
		}
	}
}
