param([Parameter(Mandatory)][int]$ParentId, [Parameter(Mandatory)][string]$BrowserFolder)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class DeviceEnumerator {}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDeviceEnumerator {
  void EnumAudioEndpoints(int flow, int state, out IntPtr devices);
  [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDevice device);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDevice {
  void Activate(ref Guid id, int context, IntPtr options, [MarshalAs(UnmanagedType.IUnknown)] out object result);
}

[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISessionManager {
  void GetAudioSessionControl(IntPtr id, int flags, out IntPtr control);
  void GetSimpleAudioVolume(IntPtr id, int flags, out IntPtr volume);
  void GetSessionEnumerator(out ISessions sessions);
}

[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISessions {
  void GetCount(out int count);
  void GetSession(int index, [MarshalAs(UnmanagedType.IUnknown)] out object session);
}

[Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISession {
  void GetState(out int state);
  void GetDisplayName(out IntPtr name);
  void SetDisplayName(IntPtr name, IntPtr context);
  void GetIconPath(out IntPtr path);
  void SetIconPath(IntPtr path, IntPtr context);
  void GetGroupingParam(out Guid group);
  void SetGroupingParam(IntPtr group, IntPtr context);
  void RegisterAudioSessionNotification(IntPtr events);
  void UnregisterAudioSessionNotification(IntPtr events);
  void GetSessionIdentifier(out IntPtr id);
  void GetSessionInstanceIdentifier(out IntPtr id);
  [PreserveSig] int GetProcessId(out int id);
}

[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IVolume {
  void SetMasterVolume(float level, IntPtr context);
  void GetMasterVolume(out float level);
  void SetMute([MarshalAs(UnmanagedType.Bool)] bool muted, IntPtr context);
  void GetMute([MarshalAs(UnmanagedType.Bool)] out bool muted);
}

public static class BrowserSound {
  static bool BelongsTo(int id, string folder) {
    try {
      using (var process = Process.GetProcessById(id)) {
        return process.MainModule.FileName.StartsWith(folder, StringComparison.OrdinalIgnoreCase);
      }
    } catch {
      return false;
    }
  }

  public static void Mute(string folder) {
    IDevice device;
    if (((IDeviceEnumerator)new DeviceEnumerator()).GetDefaultAudioEndpoint(0, 1, out device) != 0) return;
    object manager;
    var id = typeof(ISessionManager).GUID;
    device.Activate(ref id, 23, IntPtr.Zero, out manager);
    ISessions sessions;
    ((ISessionManager)manager).GetSessionEnumerator(out sessions);
    int count;
    sessions.GetCount(out count);
    for (var index = 0; index < count; index++) {
      object session;
      sessions.GetSession(index, out session);
      bool muted;
      ((IVolume)session).GetMute(out muted);
      int owner;
      if (muted || ((ISession)session).GetProcessId(out owner) != 0 || !BelongsTo(owner, folder)) continue;
      ((IVolume)session).SetMute(true, IntPtr.Zero);
    }
  }
}
'@
$folder = $BrowserFolder.TrimEnd('\') + '\'
[BrowserSound]::Mute($folder)
Write-Output 'ready'
while (Get-Process -Id $ParentId -ErrorAction SilentlyContinue) {
  try { [BrowserSound]::Mute($folder) } catch {}
  Start-Sleep -Milliseconds 50
}
