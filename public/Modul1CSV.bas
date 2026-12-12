Attribute VB_Name = "Modul1"
Option Explicit

Sub EksportujWieleMppDoCsv()
    Dim folderPath As String
    Dim outputFolderPath As String
    Dim fileName As String
    Dim fullPath As String
    Dim csvPath As String
    Dim proj As Project
    Dim openedByMacro As Boolean
    Dim fso As Object
    Dim sourceFileModified As Variant
    
    ' Folder z plikami wejœciowymi .MPP
    folderPath = "C:"
    ' Folder docelowy na pliki wynikowe .CSV
    outputFolderPath = "C:\CSV\"
    
    If Right(folderPath, 1) <> "\" Then folderPath = folderPath & "\"
    If Right(outputFolderPath, 1) <> "\" Then outputFolderPath = outputFolderPath & "\"
    
    If Dir(folderPath, vbDirectory) = "" Then
        MsgBox "Folder Ÿród³owy nie istnieje: " & folderPath, vbExclamation, "B³¹d"
        Exit Sub
    End If
    
    If Dir(outputFolderPath, vbDirectory) = "" Then
        MsgBox "Folder docelowy nie istnieje: " & outputFolderPath, vbExclamation, "B³¹d"
        Exit Sub
    End If
    
    Set fso = CreateObject("Scripting.FileSystemObject")
    
    Application.ScreenUpdating = False
    Application.DisplayAlerts = False
    
    fileName = Dir(folderPath & "*.mpp")
    
    Do While fileName <> ""
        fullPath = folderPath & fileName
        csvPath = outputFolderPath & fileName & ".csv"
        openedByMacro = False
        sourceFileModified = Empty
        
        On Error Resume Next
        sourceFileModified = fso.GetFile(fullPath).DateLastModified
        On Error GoTo 0
        
        Set proj = ZnajdzOtwartyProjekt(fullPath)
        If proj Is Nothing Then
            On Error Resume Next
            Application.FileOpenEx Name:=fullPath, ReadOnly:=True, IgnoreReadOnlyRecommended:=True
            If Err.Number <> 0 Then
                MsgBox "Nie uda³o siê otworzyæ pliku: " & fullPath & vbCrLf & "B³¹d " & Err.Number & ": " & Err.Description, vbExclamation, "B³¹d pliku"
                Err.Clear
                fileName = Dir()
                GoTo NextIteration
            End If
            On Error GoTo 0
            Set proj = ActiveProject
            openedByMacro = True
        End If
        
        If Not proj Is Nothing Then
            EksportujZadaniaProjektuDoCsv proj, csvPath, fileName, sourceFileModified
            
            If openedByMacro Then
                On Error Resume Next
                proj.Application.FileCloseEx pjDoNotSave
                On Error GoTo 0
            End If
        End If
        
NextIteration:
        fileName = Dir()
    Loop
    
    Application.DisplayAlerts = True
    Application.ScreenUpdating = True
    
    MsgBox "Eksport zakoñczony.", vbInformation, "Gotowe"
End Sub

Private Function ZnajdzOtwartyProjekt(ByVal fullPath As String) As Project
    Dim p As Project
    On Error Resume Next
    For Each p In Application.Projects
        If LCase$(p.FullName) = LCase$(fullPath) Then
            Set ZnajdzOtwartyProjekt = p
            Exit Function
        End If
    Next p
    On Error GoTo 0
    Set ZnajdzOtwartyProjekt = Nothing
End Function

Private Sub EksportujZadaniaProjektuDoCsv( _
    ByVal proj As Project, _
    ByVal csvPath As String, _
    ByVal sourceFileName As String, _
    ByVal sourceFileModified As Variant _
)
    Dim t As Task
    Dim fso As Object
    Dim ts As Object
    Dim sep As String
    Dim line As String
    Dim modDateStr As String
    Dim projNameStr As String
    
    sep = ";"
    modDateStr = FormatDateSafe(sourceFileModified)
    projNameStr = PobierzNazweProjektuSafe(proj)
    
    Set fso = CreateObject("Scripting.FileSystemObject")
    ' TristateTrue = Unicode (UTF-16 LE z BOM); TristateFalse = ANSI dla prostych skryptów
    Set ts = fso.CreateTextFile(csvPath, True, True)
    
    line = Join(Array( _
        "id", _
        "wbs", _
        "name", _
        "percent_complete", _
        "start", _
        "finish", _
        "baseline_start", _
        "baseline_finish", _
        "is_milestone", _
        "is_summary", _
        "critical", _
        "total_slack", _
        "free_slack", _
        "constraint_type", _
        "constraint_date", _
        "predecessors", _
        "successors", _
        "guid", _
        "unique_id", _
        "source_file", _
        "source_file_name", _
        "source_file_modified" _
    ), sep)
    ts.WriteLine line
    
    For Each t In proj.Tasks
        If Not t Is Nothing Then
            line = Join(Array( _
                PobierzIdSafe(t), _
                CsvEscape(NzStr(PobierzPropSafe(t, "WBS")), sep), _
                CsvEscape(NzStr(PobierzPropSafe(t, "Name")), sep), _
                FormatNumSafe(NzDbl(PobierzPropSafe(t, "PercentComplete"))), _
                FormatDateSafe(PobierzPropSafe(t, "Start")), _
                FormatDateSafe(PobierzPropSafe(t, "Finish")), _
                FormatDateSafe(PobierzPropSafe(t, "BaselineStart")), _
                FormatDateSafe(PobierzPropSafe(t, "BaselineFinish")), _
                FormatBoolSafe(PobierzPropSafe(t, "Milestone")), _
                FormatBoolSafe(PobierzPropSafe(t, "Summary")), _
                FormatBoolSafe(PobierzPropSafe(t, "Critical")), _
                FormatSlackDaysSafe(PobierzPropSafe(t, "TotalSlack")), _
                FormatSlackDaysSafe(PobierzPropSafe(t, "FreeSlack")), _
                CsvEscape(NzStr(NazwaOgraniczenia(PobierzPropSafe(t, "ConstraintType"))), sep), _
                FormatDateSafe(PobierzPropSafe(t, "ConstraintDate")), _
                CsvEscape(PobierzPoprzednikow(t), sep), _
                CsvEscape(PobierzNastepnikow(t), sep), _
                CsvEscape(NzStr(PobierzPropSafe(t, "GUID")), sep), _
                PobierzUniqueIdSafe(t), _
                CsvEscape(projNameStr, sep), _
                CsvEscape(NzStr(sourceFileName), sep), _
                CsvEscape(modDateStr, sep) _
            ), sep)
            ts.WriteLine line
        End If
    Next t
    
    ts.Close
End Sub

Private Function PobierzPropSafe(ByVal obj As Object, ByVal propName As String) As Variant
    On Error Resume Next
    PobierzPropSafe = CallByName(obj, propName, VbGet)
    If Err.Number <> 0 Then
        PobierzPropSafe = Empty
        Err.Clear
    End If
    On Error GoTo 0
End Function

Private Function PobierzNazweProjektuSafe(ByVal proj As Project) As String
    On Error Resume Next
    PobierzNazweProjektuSafe = NzStr(proj.Name)
    If Err.Number <> 0 Then
        PobierzNazweProjektuSafe = ""
        Err.Clear
    End If
    On Error GoTo 0
End Function

Private Function PobierzIdSafe(ByVal t As Task) As String
    Dim v As Variant
    v = PobierzPropSafe(t, "ID")
    If IsNumeric(v) Then
        PobierzIdSafe = CStr(CLng(v))
    Else
        PobierzIdSafe = NzStr(v)
    End If
End Function

Private Function PobierzUniqueIdSafe(ByVal t As Task) As String
    Dim v As Variant
    v = PobierzPropSafe(t, "UniqueID")
    If IsNumeric(v) Then
        PobierzUniqueIdSafe = CStr(CLng(v))
    Else
        PobierzUniqueIdSafe = NzStr(v)
    End If
End Function

Private Function NazwaOgraniczenia(ByVal constraintVal As Variant) As String
    Dim codeVal As Long
    If IsEmpty(constraintVal) Or IsNull(constraintVal) Or Not IsNumeric(constraintVal) Then
        NazwaOgraniczenia = ""
        Exit Function
    End If
    
    On Error Resume Next
    codeVal = CLng(constraintVal)
    If Err.Number <> 0 Then
        NazwaOgraniczenia = NzStr(constraintVal)
        Err.Clear
        Exit Function
    End If
    On Error GoTo 0
    
    Select Case codeVal
        Case pjASAP: NazwaOgraniczenia = "ASAP"
        Case pjALAP: NazwaOgraniczenia = "ALAP"
        Case pjMSO:  NazwaOgraniczenia = "MSO"
        Case pjMFO:  NazwaOgraniczenia = "MFO"
        Case pjSNET: NazwaOgraniczenia = "SNET"
        Case pjSNLT: NazwaOgraniczenia = "SNLT"
        Case pjFNET: NazwaOgraniczenia = "FNET"
        Case pjFNLT: NazwaOgraniczenia = "FNLT"
        Case Else:   NazwaOgraniczenia = CStr(codeVal)
    End Select
End Function

Private Function FormatSlackDaysSafe(ByVal slackMinutesVal As Variant) As String
    Dim mins As Double
    Dim daysVal As Double
    
    If IsEmpty(slackMinutesVal) Or IsNull(slackMinutesVal) Or Not IsNumeric(slackMinutesVal) Then
        FormatSlackDaysSafe = ""
        Exit Function
    End If
    
    On Error Resume Next
    mins = CDbl(slackMinutesVal)
    If Err.Number <> 0 Then
        FormatSlackDaysSafe = ""
        Err.Clear
        Exit Function
    End If
    On Error GoTo 0
    
    ' Zabezpieczenie przed skrajnymi wartoœciami technicznymi w MS Project
    If Abs(mins) > 10000000# Then
        FormatSlackDaysSafe = ""
        Exit Function
    End If
    
    ' Standardowy dzieñ roboczy = 480 minut (8 h)
    daysVal = Round(mins / 480#, 2)
    FormatSlackDaysSafe = FormatNumSafe(daysVal)
End Function

Private Function FormatBoolSafe(ByVal v As Variant) As String
    If IsEmpty(v) Or IsNull(v) Then
        FormatBoolSafe = "false"
        Exit Function
    End If
    
    On Error Resume Next
    If IsNumeric(v) Then
        FormatBoolSafe = IIf(CDbl(v) <> 0#, "true", "false")
    Else
        FormatBoolSafe = LCase$(CStr(CBool(v)))
    End If
    If Err.Number <> 0 Then
        FormatBoolSafe = "false"
        Err.Clear
    End If
    On Error GoTo 0
End Function

Private Function FormatNumSafe(ByVal numVal As Double) As String
    FormatNumSafe = Replace(CStr(Round(numVal, 2)), ",", ".")
End Function

Private Function PobierzPoprzednikow(ByVal t As Task) As String
    Dim td As TaskDependency
    Dim parts As Collection
    Set parts = New Collection
    
    On Error Resume Next
    For Each td In t.TaskDependencies
        If Not td Is Nothing Then
            If Not td.From Is Nothing And Not td.To Is Nothing Then
                ' Poprzednikiem zadania t jest td.From, gdy td.To to zadanie t
                If td.To.UniqueID = t.UniqueID Then
                    parts.Add CStr(td.From.UniqueID) & ":" & TypZaleznosci(td.Type) & FormatLag(td.Lag, td.lagType)
                End If
            End If
        End If
    Next td
    On Error GoTo 0
    
    PobierzPoprzednikow = PolaczKolekcje(parts, "|")
End Function

Private Function PobierzNastepnikow(ByVal t As Task) As String
    Dim td As TaskDependency
    Dim parts As Collection
    Set parts = New Collection
    
    On Error Resume Next
    For Each td In t.TaskDependencies
        If Not td Is Nothing Then
            If Not td.From Is Nothing And Not td.To Is Nothing Then
                ' Nastêpnikiem zadania t jest td.To, gdy td.From to zadanie t
                If td.From.UniqueID = t.UniqueID Then
                    parts.Add CStr(td.To.UniqueID) & ":" & TypZaleznosci(td.Type) & FormatLag(td.Lag, td.lagType)
                End If
            End If
        End If
    Next td
    On Error GoTo 0
    
    PobierzNastepnikow = PolaczKolekcje(parts, "|")
End Function

Private Function TypZaleznosci(ByVal depType As Variant) As String
    If Not IsNumeric(depType) Then
        TypZaleznosci = "FS"
        Exit Function
    End If
    
    Select Case CLng(depType)
        Case pjFinishToStart: TypZaleznosci = "FS"
        Case pjStartToStart: TypZaleznosci = "SS"
        Case pjFinishToFinish: TypZaleznosci = "FF"
        Case pjStartToFinish: TypZaleznosci = "SF"
        Case Else: TypZaleznosci = "FS"
    End Select
End Function

Private Function FormatLag(ByVal lagVal As Variant, ByVal lagType As Variant) As String
    Dim rawLag As Double
    Dim daysLag As Double
    
    If IsEmpty(lagVal) Or IsNull(lagVal) Or Not IsNumeric(lagVal) Then
        FormatLag = ""
        Exit Function
    End If
    
    On Error Resume Next
    rawLag = CDbl(lagVal)
    On Error GoTo 0
    
    If rawLag = 0 Then
        FormatLag = ""
        Exit Function
    End If
    
    ' W MS Project td.Lag jest zwykle w dziesi¹tych czêœciach minuty (8h * 60m * 10 = 4800)
    daysLag = Round(rawLag / 4800#, 1)
    
    If daysLag = 0 Then
        FormatLag = ""
    ElseIf daysLag > 0 Then
        FormatLag = "+" & Replace(CStr(daysLag), ",", ".") & "d"
    Else
        FormatLag = Replace(CStr(daysLag), ",", ".") & "d"
    End If
End Function

Private Function PolaczKolekcje(ByVal col As Collection, ByVal delim As String) As String
    Dim i As Long
    Dim res As String
    If col Is Nothing Then
        PolaczKolekcje = ""
        Exit Function
    End If
    
    For i = 1 To col.Count
        If i > 1 Then res = res & delim
        res = res & NzStr(col(i))
    Next i
    PolaczKolekcje = res
End Function

Private Function FormatDateSafe(ByVal dt As Variant) As String
    If IsEmpty(dt) Or IsNull(dt) Then
        FormatDateSafe = ""
        Exit Function
    End If
    
    On Error Resume Next
    If IsDate(dt) Then
        If Year(CDate(dt)) > 1900 And Year(CDate(dt)) < 2100 Then
            FormatDateSafe = Format$(CDate(dt), "yyyy-mm-dd hh:nn")
            On Error GoTo 0
            Exit Function
        End If
    End If
    On Error GoTo 0
    FormatDateSafe = ""
End Function

Private Function NzStr(ByVal v As Variant) As String
    If IsNull(v) Or IsEmpty(v) Then
        NzStr = ""
        Exit Function
    End If
    
    On Error Resume Next
    NzStr = CStr(v)
    If Err.Number <> 0 Then
        NzStr = ""
        Err.Clear
    End If
    On Error GoTo 0
End Function

Private Function NzDbl(ByVal v As Variant) As Double
    If IsNull(v) Or IsEmpty(v) Then
        NzDbl = 0#
        Exit Function
    End If
    
    On Error Resume Next
    If IsNumeric(v) Then
        NzDbl = CDbl(v)
    Else
        NzDbl = 0#
    End If
    If Err.Number <> 0 Then
        NzDbl = 0#
        Err.Clear
    End If
    On Error GoTo 0
End Function

Private Function CsvEscape(ByVal textVal As String, ByVal sep As String) As String
    Dim cleaned As String
    cleaned = Replace(textVal, vbCrLf, " ")
    cleaned = Replace(cleaned, vbCr, " ")
    cleaned = Replace(cleaned, vbLf, " ")
    
    If InStr(cleaned, sep) > 0 Or InStr(cleaned, """") > 0 Then
        CsvEscape = """" & Replace(cleaned, """", """""") & """"
    Else
        CsvEscape = cleaned
    End If
End Function

