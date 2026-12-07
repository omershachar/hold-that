# Included in the Windows installer (nsis.include in package.json).
#
# Until v0.21.0 the game was installed as "Battle Room". To Windows that is another program: another appId, so another
# key in the registry, another folder, other shortcuts. Once this version is in place, that one is removed by its own
# uninstaller, so a player ends with one game and not two. The saves are not in its folder and are kept
# (/KEEP_APP_DATA and --updated: an uninstall that is part of an update never deletes app data).
# The old names below are that install's identity and must stay as long as anyone may still have it installed.
!define OLD_GAME_KEY "ac4d08d6-71cc-573f-a7ec-63d77198dd27" # the uninstall key electron-builder made from appId io.github.battleroom.game
!define OLD_GAME_NAME "Battle Room"

!macro removeOldGame ROOT MODE
  ClearErrors
  ReadRegStr $R6 ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall\${OLD_GAME_KEY}" "UninstallString"
  ${if} $R6 != ""
    # "C:\...\Battle Room\Uninstall Battle Room.exe" /currentuser: the path between the quotes, and its folder
    !insertmacro GetInQuotes $R7 "$R6"
    ReadRegStr $R8 ${ROOT} "Software\${OLD_GAME_KEY}" "InstallLocation"
    ${if} $R8 == ""
      Push $R7
      Call GetFileParent
      Pop $R8
    ${endif}
    ${if} $R8 == $INSTDIR
      # the player chose the old game's folder for this one: its uninstaller would delete what was just installed.
      # Only what carries the old name goes
      Delete "$INSTDIR\${OLD_GAME_NAME}.exe"
      Delete "$INSTDIR\Uninstall ${OLD_GAME_NAME}.exe"
      Delete "$DESKTOP\${OLD_GAME_NAME}.lnk"
      Delete "$SMPROGRAMS\${OLD_GAME_NAME}.lnk"
      DeleteRegKey ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall\${OLD_GAME_KEY}"
      DeleteRegKey ${ROOT} "Software\${OLD_GAME_KEY}"
    ${elseif} ${FileExists} "$R7"
      # run from a copy, with _?= so it works in place and this waits for it to finish
      CopyFiles /SILENT "$R7" "$PLUGINSDIR\old-game-uninstaller.exe"
      ExecWait '"$PLUGINSDIR\old-game-uninstaller.exe" /S /KEEP_APP_DATA ${MODE} --updated _?=$R8' $R9
      DetailPrint "The game under its old name was removed: $R9"
    ${else}
      # its files are gone already: only the entry in the installed programs is left
      DeleteRegKey ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall\${OLD_GAME_KEY}"
      DeleteRegKey ${ROOT} "Software\${OLD_GAME_KEY}"
    ${endif}
    ClearErrors
  ${endif}
!macroend

!macro customInstall
  !insertmacro removeOldGame HKCU "/currentuser"
  ${if} $installMode == "all"
    !insertmacro removeOldGame HKLM "/allusers"
  ${endif}
!macroend
