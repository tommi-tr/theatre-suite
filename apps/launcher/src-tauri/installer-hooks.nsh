; Launchers up to 0.4 opened ".theatre" files (the index of a show). From 0.5 the launcher has no shows: an update
; removes that association, which the new installer would otherwise leave behind. The files are not touched.
!macro NSIS_HOOK_POSTINSTALL
  ReadRegStr $0 SHCTX "Software\Classes\.theatre" ""
  ${If} $0 == "Theatre Suite show"
    DeleteRegKey SHCTX "Software\Classes\.theatre"
  ${EndIf}
  DeleteRegKey SHCTX "Software\Classes\Theatre Suite show"
!macroend
