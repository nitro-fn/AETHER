$ErrorActionPreference = 'Stop'

$hashSrc = @'
using System;
namespace TestHash.Patent
{
    public static class HashFuncs
    {
        public static uint[] WordSwap(byte[] a, int sz, byte[] md5)
        {
            if (sz < 2 || (sz & 1) == 1) throw new ArgumentException("bad sz");
            unchecked {
                uint o1 = 0, o2 = 0; int ta = 0, ts = sz;
                int ti = ((sz - 2) >> 1) + 1;
                uint c0 = (BitConverter.ToUInt32(md5, 0) | 1) + 0x69FB0000;
                uint c1 = (BitConverter.ToUInt32(md5, 4) | 1) + 0x13DB0000;
                for (uint i = (uint)ti; i > 0; i--) {
                    uint n = BitConverter.ToUInt32(a, ta) + o1; ta += 8; ts -= 2;
                    uint v1 = 0x79F8A395 * (n * c0 - 0x10FA9605 * (n >> 16)) + 0x689B6B9F * ((n * c0 - 0x10FA9605 * (n >> 16)) >> 16);
                    uint v2 = 0xEA970001 * v1 - 0x3C101569 * (v1 >> 16);
                    uint v3 = BitConverter.ToUInt32(a, ta - 4) + v2;
                    uint v4 = v3 * c1 - 0x3CE8EC25 * (v3 >> 16);
                    uint v5 = 0x59C3AF2D * v4 - 0x2232E0F1 * (v4 >> 16);
                    o1 = 0x1EC90001 * v5 + 0x35BD1EC9 * (v5 >> 16);
                    o2 += o1 + v2;
                }
                if (ts == 1) {
                    uint n = BitConverter.ToUInt32(a, ta) + o1;
                    uint v1 = n * c0 - 0x10FA9605 * (n >> 16);
                    uint v2 = 0xEA970001 * (0x79F8A395 * v1 + 0x689B6B9F * (v1 >> 16)) - 0x3C101569 * ((0x79F8A395 * v1 + 0x689B6B9F * (v1 >> 16)) >> 16);
                    uint v3 = v2 * c1 - 0x3CE8EC25 * (v2 >> 16);
                    o1 = 0x1EC90001 * (0x59C3AF2D * v3 - 0x2232E0F1 * (v3 >> 16)) + 0x35BD1EC9 * ((0x59C3AF2D * v3 - 0x2232E0F1 * (v3 >> 16)) >> 16);
                    o2 += o1 + v2;
                }
                return new uint[] { o1, o2 };
            }
        }

        public static uint[] Reversible(byte[] a, int sz, byte[] md5)
        {
            if (sz < 2 || (sz & 1) == 1) throw new ArgumentException("bad sz");
            unchecked {
                uint o1 = 0, o2 = 0; int ta = 0, ts = sz;
                int ti = ((sz - 2) >> 1) + 1;
                uint c0 = BitConverter.ToUInt32(md5, 0) | 1;
                uint c1 = BitConverter.ToUInt32(md5, 4) | 1;
                for (uint i = (uint)ti; i > 0; i--) {
                    uint n = (BitConverter.ToUInt32(a, ta) + o1) * c0;
                    n = 0xB1110000 * n - 0x30674EEF * (n >> 16); ta += 8; ts -= 2;
                    uint v1 = 0x5B9F0000 * n - 0x78F7A461 * (n >> 16);
                    uint v2 = 0x1D830000 * (0x12CEB96D * (v1 >> 16) - 0x46930000 * v1) + 0x257E1D83 * ((0x12CEB96D * (v1 >> 16) - 0x46930000 * v1) >> 16);
                    uint v3 = BitConverter.ToUInt32(a, ta - 4) + v2;
                    uint v4 = 0x16F50000 * c1 * v3 - 0x5D8BE90B * (c1 * v3 >> 16);
                    uint v5 = 0x2B890000 * (0x96FF0000 * v4 - 0x2C7C6901 * (v4 >> 16)) + 0x7C932B89 * ((0x96FF0000 * v4 - 0x2C7C6901 * (v4 >> 16)) >> 16);
                    o1 = 0x9F690000 * v5 - 0x405B6097 * (v5 >> 16);
                    o2 += o1 + v2;
                }
                if (ts == 1) {
                    uint n = BitConverter.ToUInt32(a, ta) + o1;
                    uint v1 = 0xB1110000 * c0 * n - 0x30674EEF * ((c0 * n) >> 16);
                    uint v2 = 0x5B9F0000 * v1 - 0x78F7A461 * (v1 >> 16);
                    uint v3 = 0x1D830000 * (0x12CEB96D * (v2 >> 16) - 0x46930000 * v2) + 0x257E1D83 * ((0x12CEB96D * (v2 >> 16) - 0x46930000 * v2) >> 16);
                    uint v4 = 0x16F50000 * c1 * v3 - 0x5D8BE90B * ((c1 * v3) >> 16);
                    uint v5 = 0x96FF0000 * v4 - 0x2C7C6901 * (v4 >> 16);
                    o1 = 0x9F690000 * (0x2B890000 * v5 + 0x7C932B89 * (v5 >> 16)) - 0x405B6097 * ((0x2B890000 * v5 + 0x7C932B89 * (v5 >> 16)) >> 16);
                    o2 += o1 + v2;
                }
                return new uint[] { o1, o2 };
            }
        }
    }
}
'@
Add-Type -Language CSharp -TypeDefinition $hashSrc

$sig = @'
[DllImport("advapi32.dll", CharSet = CharSet.Auto)]
public static extern int RegQueryInfoKey(
    Microsoft.Win32.SafeHandles.SafeRegistryHandle hKey,
    System.Text.StringBuilder lpClass,
    [In, Out] ref uint lpcbClass,
    uint lpReserved,
    out uint lpcSubKeys,
    out uint lpcbMaxSubKeyLen,
    out uint lpcbMaxClassLen,
    out uint lpcValues,
    out uint lpcbMaxValueNameLen,
    out uint lpcbMaxValueLen,
    out uint lpcbSecurityDescriptor,
    out System.Runtime.InteropServices.ComTypes.FILETIME lpftLastWriteTime);
'@
$imports = Add-Type -MemberDefinition $sig -Name Imported -Namespace TestHash -Using System.Text -PassThru

function Get-WriteTime([string]$path) {
    $key = Get-Item -LiteralPath $path -ErrorAction Stop
    $sb = New-Object System.Text.StringBuilder 16384
    $len = [uint32]16384
    $ft = New-Object System.Runtime.InteropServices.ComTypes.FILETIME
    $rc = $imports::RegQueryInfoKey($key.Handle, $sb, [ref]$len, 0, [ref]$null, [ref]$null, [ref]$null, [ref]$null, [ref]$null, [ref]$null, [ref]$null, [ref]$ft)
    if ($rc -ne 0) { throw "RegQueryInfoKey $rc" }
    $high = [BitConverter]::ToUInt32([BitConverter]::GetBytes($ft.dwHighDateTime), 0)
    $low = [BitConverter]::ToUInt32([BitConverter]::GetBytes($ft.dwLowDateTime), 0)
    $ticks = ([int64]$high -shl 32) -bor $low
    $dt = [datetime]::FromFileTime($ticks)
    $trunc = (New-Object DateTime $dt.Year, $dt.Month, $dt.Day, $dt.Hour, $dt.Minute, 0, $dt.Kind).ToFileTime()
    return [string]::Format('{0:x8}{1:x8}', $trunc -shr 32, $trunc -band [uint32]::MaxValue)
}

function Compute-Hash([string]$inputString) {
    $bytes = New-Object System.Collections.ArrayList
    foreach ($b in [Text.Encoding]::Unicode.GetBytes($inputString)) { [void]$bytes.Add($b) }
    [void]$bytes.Add(0); [void]$bytes.Add(0)
    $a = [byte[]]$bytes
    $md5 = [Security.Cryptography.HashAlgorithm]::Create('MD5').ComputeHash($a)
    $size = ($a.Count -shr 2) - (($a.Count -shr 2) -band 1)
    $w = [TestHash.Patent.HashFuncs]::WordSwap($a, $size, $md5)
    $r = [TestHash.Patent.HashFuncs]::Reversible($a, $size, $md5)
    $val = ([int64]$w[1] -bxor $r[1]) -shl 32 -bor ([int64]$w[0] -bxor $r[0])
    return [Convert]::ToBase64String([BitConverter]::GetBytes([int64]$val))
}

$sid = ([Security.Principal.WindowsIdentity]::GetCurrent()).User.Value
$guid = 'User Choice set via Windows User Experience {D18B6DD5-6124-4341-9318-804003BAFA0B}'
$targets = @(
  @{ Key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.html\UserChoice'; Ext = '.html'; Prog = 'ChromeHTML' },
  @{ Key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.html\UserChoiceLatest'; Ext = '.html'; Prog = 'ChromeHTML' },
  @{ Key = 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice'; Ext = 'http'; Prog = 'ChromeHTML' },
  @{ Key = 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoiceLatest'; Ext = 'http'; Prog = 'ChromeHTML' },
  @{ Key = 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice'; Ext = 'https'; Prog = 'ChromeHTML' },
  @{ Key = 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoiceLatest'; Ext = 'https'; Prog = 'ChromeHTML' }
)
foreach ($t in $targets) {
    $actual = (Get-ItemProperty -LiteralPath $t.Key -ErrorAction Stop).Hash
    $write = Get-WriteTime $t.Key
    $input = ("{0}{1}{2}{3}{4}" -f $t.Ext, $sid, $t.Prog, $write, $guid).ToLowerInvariant()
    $computed = Compute-Hash $input
    Write-Output ("{0} actual={1} computed={2} match={3} write={4}" -f $t.Ext, $actual, $computed, ($actual -eq $computed), $write)
}
