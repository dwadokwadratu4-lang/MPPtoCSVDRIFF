Attribute VB_Name = "Modul1"
Option Explicit

' =============================================================================
' PlanDiff CSV — Eksport wielu plików MS Project (.mpp) z folderu do CSV (;)
' Kodowanie wyjściowe: UTF-16 LE z BOM (natywne Unicode dla Windows / MS Project)
' =============================================================================
Public Sub EksportujWieleMppDoCsv()
    Dim fdSource As FileDialog
    Dim fdOut As FileDialog
    Dim srcFolder As String
    Dim outFolder As String
    Dim mppFile As String
    Dim selectedFiles As New Collection
    Dim fItem As Variant
    Dim proj As Project
    Dim t As Task
    Dim csvPath As String
    Dim sb As Object
    Dim fso As Object
    Dim exportedCount As Long
    Dim oldAlerts As Boolean

    On Error GoTo ErrHandler

    Set fdSource = Application.FileDialog(msoFileDialogFolderPicker)
    With fdSource
        .Title = "Wybierz folder z plikami MS Project (.mpp) do eksportu CSV"
        If .Show <> -1 Then Exit Sub
        srcFolder = .SelectedItems(1)
    End With

    If Right$(srcFolder, 1) <> "\" Then srcFolder = srcFolder & "\"

    mppFile = Dir$(srcFolder & "*.mpp")
    Do While mppFile <> ""
        selectedFiles.Add srcFolder & mppFile
        mppFile = Dir$()
    Loop

    If selectedFiles.Count = 0 Then
        MsgBox "W wybranym folderze nie znaleziono żadnych plików *.mpp.", vbExclamation, "PlanDiff CSV"
        Exit Sub
    End If

    Set fdOut = Application.FileDialog(msoFileDialogFolderPicker)
    With fdOut
        .Title = "Wybierz folder docelowy dla plików CSV"
        .InitialFileName = srcFolder
        If .Show <> -1 Then Exit Sub
        outFolder = .SelectedItems(1)
    End With

    If Right$(outFolder, 1) <> "\" Then outFolder = outFolder & "\"

    Set fso = CreateObject("Scripting.FileSystemObject")
    oldAlerts = Application.DisplayAlerts
    Application.DisplayAlerts = False
    exportedCount = 0

    For Each fItem In selectedFiles
        Dim fullPath As String
        Dim baseName As String
        Dim fileModStr As String
        Dim hoursPerDay As Double
        Dim lineText As String

        fullPath = CStr(fItem)
        Application.FileOpenEx Name:=fullPath, ReadOnly:=True, IgnoreReadOnlyRecommended:=True
        Set proj = Application.ActiveProject

        baseName = fso.GetBaseName(fullPath)
        csvPath = outFolder & baseName & ".csv"
        fileModStr = Format$(FileDateTime(fullPath), "yyyy-mm-dd hh:nn")
        hoursPerDay = proj.HoursPerDay
        If hoursPerDay <= 0 Then hoursPerDay = 8

        Set sb = CreateObject("ADODB.Stream")
        sb.Type = 2 ' adTypeText
        sb.Charset = "unicode" ' UTF-16 LE z BOM (FF FE)
        sb.Open

        sb.WriteText "id;wbs;name;percent_complete;start;finish;baseline_start;baseline_finish;" & _
                     "is_milestone;is_summary;critical;total_slack;free_slack;" & _
                     "constraint_type;constraint_date;predecessors;successors;" & _
                     "guid;unique_id;source_file;source_file_name;source_file_modified", 1

        For Each t In proj.Tasks
            If Not t Is Nothing Then
                Dim guidVal As String
                guidVal = SafeGetGuid(t)

                lineText = Join(Array( _
                    CStr(t.ID), _
                    CsvEscape(t.WBS), _
                    CsvEscape(t.Name), _
                    CStr(t.PercentComplete) & "%", _
                    FmtMspDate(t.Start), _
                    FmtMspDate(t.Finish), _
                    FmtMspDate(t.BaselineStart), _
                    FmtMspDate(t.BaselineFinish), _
                    IIf(t.Milestone, "True", "False"), _
                    IIf(t.Summary, "True", "False"), _
                    IIf(t.Critical, "True", "False"), _
                    FmtSlackDays(t.TotalSlack, hoursPerDay), _
                    FmtSlackDays(t.FreeSlack, hoursPerDay), _
                    CsvEscape(ConstraintLabel(t.ConstraintType)), _
                    FmtMspDate(t.ConstraintDate), _
                    CsvEscape(CStr(t.Predecessors)), _
                    CsvEscape(CStr(t.Successors)), _
                    CsvEscape(guidVal), _
                    CStr(t.UniqueID), _
                    CsvEscape(fullPath), _
                    CsvEscape(proj.Name), _
                    CsvEscape(fileModStr) _
                ), ";")

                sb.WriteText lineText, 1
            End If
        Next t

        sb.SaveToFile csvPath, 2 ' adSaveCreateOverWrite
        sb.Close
        Set sb = Nothing

        Application.FileCloseEx pjDoNotSave
        exportedCount = exportedCount + 1
    Next fItem

    Application.DisplayAlerts = oldAlerts
    MsgBox "Zakończono eksport " & exportedCount & " plików CSV (UTF-16 LE) do folderu:" & vbCrLf & outFolder, vbInformation, "PlanDiff CSV"
    Exit Sub

ErrHandler:
    Application.DisplayAlerts = oldAlerts
    On Error Resume Next
    If Not sb Is Nothing Then sb.Close
    MsgBox "Błąd podczas eksportu: " & Err.Description, vbCritical, "PlanDiff CSV"
End Sub

Private Function SafeGetGuid(ByVal t As Task) As String
    On Error Resume Next
    SafeGetGuid = CStr(t.Guid)
    If Err.Number <> 0 Then
        Err.Clear
        SafeGetGuid = CStr(t.UniqueID)
    End If
End Function

Private Function CsvEscape(ByVal val As String) As String
    Dim cleaned As String
    cleaned = Replace(val, vbCrLf, " ")
    cleaned = Replace(cleaned, vbCr, " ")
    cleaned = Replace(cleaned, vbLf, " ")
    If InStr(cleaned, ";") > 0 Or InStr(cleaned, """") > 0 Then
        CsvEscape = """" & Replace(cleaned, """", """""") & """"
    Else
        CsvEscape = cleaned
    End If
End Function

Private Function FmtMspDate(ByVal v As Variant) As String
    On Error GoTo EmptyDate
    If IsDate(v) Then
        FmtMspDate = Format$(CDate(v), "yyyy-mm-dd hh:nn")
        Exit Function
    End If
EmptyDate:
    FmtMspDate = ""
End Function

Private Function FmtSlackDays(ByVal slackMinutes As Variant, ByVal hoursPerDay As Double) As String
    On Error GoTo FallbackSlack
    Dim d As Double
    d = CDbl(slackMinutes) / (60# * hoursPerDay)
    FmtSlackDays = Replace(Format$(Round(d, 2), "0.##"), ",", ".") & " d"
    Exit Function
FallbackSlack:
    FmtSlackDays = "0 d"
End Function

Private Function ConstraintLabel(ByVal cType As Long) As String
    Select Case cType
        Case pjASAP: ConstraintLabel = "Jak najwcześniej"
        Case pjALAP: ConstraintLabel = "Jak najpóźniej"
        Case pjMSO: ConstraintLabel = "Musi rozpocząć się"
        Case pjMFO: ConstraintLabel = "Musi zakończyć się"
        Case pjSNET: ConstraintLabel = "Rozpocznij nie wcześniej niż"
        Case pjSNLT: ConstraintLabel = "Rozpocznij nie później niż"
        Case pjFNET: ConstraintLabel = "Zakończ nie wcześniej niż"
        Case pjFNLT: ConstraintLabel = "Zakończ nie później niż"
        Case Else: ConstraintLabel = CStr(cType)
    End Select
End Function
