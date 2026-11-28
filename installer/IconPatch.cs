// Aether icon patcher — replaces RT_ICON / RT_GROUP_ICON resources in a PE image.
// Used at package time so the shipped Aether.exe carries the branded icon without
// pulling a code-signing toolchain into the build.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

static class IconPatch
{
    const int RT_ICON = 3;
    const int RT_GROUP_ICON = 14;

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr LoadLibraryEx(string fileName, IntPtr file, uint flags);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool FreeLibrary(IntPtr module);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool EnumResourceNames(IntPtr module, IntPtr type, EnumNameProc proc, IntPtr param);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool EnumResourceLanguages(IntPtr module, IntPtr type, IntPtr name, EnumLangProc proc, IntPtr param);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr BeginUpdateResource(string fileName, bool deleteExisting);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool UpdateResource(IntPtr update, IntPtr type, IntPtr name, ushort language, byte[] data, uint size);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EndUpdateResource(IntPtr update, bool discard);

    delegate bool EnumNameProc(IntPtr module, IntPtr type, IntPtr name, IntPtr param);
    delegate bool EnumLangProc(IntPtr module, IntPtr type, IntPtr name, ushort language, IntPtr param);

    struct IcoEntry
    {
        public byte Width;
        public byte Height;
        public byte Colors;
        public ushort Planes;
        public ushort Bits;
        public byte[] Data;
    }

    static List<IcoEntry> ReadIco(string path)
    {
        byte[] raw = File.ReadAllBytes(path);
        if (raw.Length < 6 || BitConverter.ToUInt16(raw, 0) != 0 || BitConverter.ToUInt16(raw, 2) != 1)
            throw new InvalidDataException("Not an ICO file: " + path);

        int count = BitConverter.ToUInt16(raw, 4);
        List<IcoEntry> list = new List<IcoEntry>(count);
        for (int i = 0; i < count; i++)
        {
            int o = 6 + i * 16;
            IcoEntry e = new IcoEntry();
            e.Width = raw[o];
            e.Height = raw[o + 1];
            e.Colors = raw[o + 2];
            e.Planes = BitConverter.ToUInt16(raw, o + 4);
            e.Bits = BitConverter.ToUInt16(raw, o + 6);
            int size = (int)BitConverter.ToUInt32(raw, o + 8);
            int offset = (int)BitConverter.ToUInt32(raw, o + 12);
            e.Data = new byte[size];
            Buffer.BlockCopy(raw, offset, e.Data, 0, size);
            list.Add(e);
        }
        return list;
    }

    static byte[] BuildGroup(List<IcoEntry> icons)
    {
        // GRPICONDIR + GRPICONDIRENTRY[] (14 bytes each, ids are 1-based)
        MemoryStream ms = new MemoryStream();
        BinaryWriter w = new BinaryWriter(ms);
        w.Write((ushort)0);
        w.Write((ushort)1);
        w.Write((ushort)icons.Count);
        for (int i = 0; i < icons.Count; i++)
        {
            IcoEntry e = icons[i];
            w.Write(e.Width);
            w.Write(e.Height);
            w.Write(e.Colors);
            w.Write((byte)0);
            w.Write(e.Planes);
            w.Write(e.Bits);
            w.Write((uint)e.Data.Length);
            w.Write((ushort)(i + 1));
        }
        w.Flush();
        return ms.ToArray();
    }

    static void Patch(string exePath, string icoPath)
    {
        List<IcoEntry> icons = ReadIco(icoPath);
        byte[] group = BuildGroup(icons);

        IntPtr module = LoadLibraryEx(exePath, IntPtr.Zero, 0x00000002 /* DONT_RESOLVE_DLL_REFERENCES */);
        if (module == IntPtr.Zero)
            throw new IOException("LoadLibraryEx failed: " + Marshal.GetLastWin32Error());

        List<int> iconIds = new List<int>();
        List<int> groupIds = new List<int>();
        List<ushort> languages = new List<ushort>();

        EnumNameProc collectIcons = delegate(IntPtr m, IntPtr t, IntPtr n, IntPtr p)
        {
            long id = n.ToInt64();
            if (id >= 0 && id < 0x10000) iconIds.Add((int)id);
            return true;
        };
        EnumNameProc collectGroups = delegate(IntPtr m, IntPtr t, IntPtr n, IntPtr p)
        {
            long id = n.ToInt64();
            if (id >= 0 && id < 0x10000) groupIds.Add((int)id);
            return true;
        };
        EnumLangProc collectLangs = delegate(IntPtr m, IntPtr t, IntPtr n, ushort lang, IntPtr p)
        {
            if (!languages.Contains(lang)) languages.Add(lang);
            return true;
        };

        EnumResourceNames(module, new IntPtr(RT_ICON), collectIcons, IntPtr.Zero);
        EnumResourceNames(module, new IntPtr(RT_GROUP_ICON), collectGroups, IntPtr.Zero);
        if (groupIds.Count > 0)
            EnumResourceLanguages(module, new IntPtr(RT_GROUP_ICON), new IntPtr(groupIds[0]), collectLangs, IntPtr.Zero);
        FreeLibrary(module);

        ushort language = languages.Count > 0 ? languages[0] : (ushort)1033;

        IntPtr update = BeginUpdateResource(exePath, false);
        if (update == IntPtr.Zero)
            throw new IOException("BeginUpdateResource failed: " + Marshal.GetLastWin32Error());

        try
        {
            foreach (int id in iconIds)
                UpdateResource(update, new IntPtr(RT_ICON), new IntPtr(id), language, null, 0);
            foreach (int id in groupIds)
                UpdateResource(update, new IntPtr(RT_GROUP_ICON), new IntPtr(id), language, null, 0);

            for (int i = 0; i < icons.Count; i++)
            {
                if (!UpdateResource(update, new IntPtr(RT_ICON), new IntPtr(i + 1), language, icons[i].Data, (uint)icons[i].Data.Length))
                    throw new IOException("RT_ICON write failed: " + Marshal.GetLastWin32Error());
            }
            if (!UpdateResource(update, new IntPtr(RT_GROUP_ICON), new IntPtr(1), language, group, (uint)group.Length))
                throw new IOException("RT_GROUP_ICON write failed: " + Marshal.GetLastWin32Error());
        }
        finally
        {
            EndUpdateResource(update, false);
        }

        Console.WriteLine("PATCHED " + exePath + " icons=" + icons.Count + " lang=" + language);
    }

    static int Main(string[] args)
    {
        if (args.Length < 2)
        {
            Console.WriteLine("usage: IconPatch.exe <exe> <ico>");
            return 2;
        }
        try
        {
            Patch(args[0], args[1]);
            return 0;
        }
        catch (Exception ex)
        {
            Console.WriteLine("PATCH_FAIL " + ex.Message);
            return 1;
        }
    }
}
