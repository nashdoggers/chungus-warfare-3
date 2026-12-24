; Made by gen_winmm.js from the export list of the real winmm.dll. Do not edit.
; p_NNN is what the program calls: a jump through winmm_slots[NNN]. A slot first leads to l_NNN, which asks
; winmm_resolve (proxy.c) for the real function on the first call; from then on the slot holds its address.
EXTERN winmm_resolve:PROC
PUBLIC winmm_slots

.data
ALIGN 8
winmm_slots LABEL QWORD
    DQ l_000
    DQ l_001
    DQ l_002
    DQ l_003
    DQ l_004
    DQ l_005
    DQ l_006
    DQ l_007
    DQ l_008
    DQ l_009
    DQ l_010
    DQ l_011
    DQ l_012
    DQ l_013
    DQ l_014
    DQ l_015
    DQ l_016
    DQ l_017
    DQ l_018
    DQ l_019
    DQ l_020
    DQ l_021
    DQ l_022
    DQ l_023
    DQ l_024
    DQ l_025
    DQ l_026
    DQ l_027
    DQ l_028
    DQ l_029
    DQ l_030
    DQ l_031
    DQ l_032
    DQ l_033
    DQ l_034
    DQ l_035
    DQ l_036
    DQ l_037
    DQ l_038
    DQ l_039
    DQ l_040
    DQ l_041
    DQ l_042
    DQ l_043
    DQ l_044
    DQ l_045
    DQ l_046
    DQ l_047
    DQ l_048
    DQ l_049
    DQ l_050
    DQ l_051
    DQ l_052
    DQ l_053
    DQ l_054
    DQ l_055
    DQ l_056
    DQ l_057
    DQ l_058
    DQ l_059
    DQ l_060
    DQ l_061
    DQ l_062
    DQ l_063
    DQ l_064
    DQ l_065
    DQ l_066
    DQ l_067
    DQ l_068
    DQ l_069
    DQ l_070
    DQ l_071
    DQ l_072
    DQ l_073
    DQ l_074
    DQ l_075
    DQ l_076
    DQ l_077
    DQ l_078
    DQ l_079
    DQ l_080
    DQ l_081
    DQ l_082
    DQ l_083
    DQ l_084
    DQ l_085
    DQ l_086
    DQ l_087
    DQ l_088
    DQ l_089
    DQ l_090
    DQ l_091
    DQ l_092
    DQ l_093
    DQ l_094
    DQ l_095
    DQ l_096
    DQ l_097
    DQ l_098
    DQ l_099
    DQ l_100
    DQ l_101
    DQ l_102
    DQ l_103
    DQ l_104
    DQ l_105
    DQ l_106
    DQ l_107
    DQ l_108
    DQ l_109
    DQ l_110
    DQ l_111
    DQ l_112
    DQ l_113
    DQ l_114
    DQ l_115
    DQ l_116
    DQ l_117
    DQ l_118
    DQ l_119
    DQ l_120
    DQ l_121
    DQ l_122
    DQ l_123
    DQ l_124
    DQ l_125
    DQ l_126
    DQ l_127
    DQ l_128
    DQ l_129
    DQ l_130
    DQ l_131
    DQ l_132
    DQ l_133
    DQ l_134
    DQ l_135
    DQ l_136
    DQ l_137
    DQ l_138
    DQ l_139
    DQ l_140
    DQ l_141
    DQ l_142
    DQ l_143
    DQ l_144
    DQ l_145
    DQ l_146
    DQ l_147
    DQ l_148
    DQ l_149
    DQ l_150
    DQ l_151
    DQ l_152
    DQ l_153
    DQ l_154
    DQ l_155
    DQ l_156
    DQ l_157
    DQ l_158
    DQ l_159
    DQ l_160
    DQ l_161
    DQ l_162
    DQ l_163
    DQ l_164
    DQ l_165
    DQ l_166
    DQ l_167
    DQ l_168
    DQ l_169
    DQ l_170
    DQ l_171
    DQ l_172
    DQ l_173
    DQ l_174
    DQ l_175
    DQ l_176
    DQ l_177
    DQ l_178
    DQ l_179
    DQ l_180

.code
; eax = export number. Keeps every register that can carry an argument, then goes on to the real function.
winmm_lazy PROC FRAME
    sub rsp, 88h
    .allocstack 88h
    .endprolog
    mov [rsp+20h], rcx
    mov [rsp+28h], rdx
    mov [rsp+30h], r8
    mov [rsp+38h], r9
    movdqa [rsp+40h], xmm0
    movdqa [rsp+50h], xmm1
    movdqa [rsp+60h], xmm2
    movdqa [rsp+70h], xmm3
    mov ecx, eax
    call winmm_resolve
    mov rcx, [rsp+20h]
    mov rdx, [rsp+28h]
    mov r8, [rsp+30h]
    mov r9, [rsp+38h]
    movdqa xmm0, [rsp+40h]
    movdqa xmm1, [rsp+50h]
    movdqa xmm2, [rsp+60h]
    movdqa xmm3, [rsp+70h]
    add rsp, 88h
    jmp rax
winmm_lazy ENDP

p_000 PROC ; ordinal 2
    jmp QWORD PTR [winmm_slots + 0]
p_000 ENDP
l_000 PROC
    mov eax, 0
    jmp winmm_lazy
l_000 ENDP
p_001 PROC ; mciExecute
    jmp QWORD PTR [winmm_slots + 8]
p_001 ENDP
l_001 PROC
    mov eax, 1
    jmp winmm_lazy
l_001 ENDP
p_002 PROC ; CloseDriver
    jmp QWORD PTR [winmm_slots + 16]
p_002 ENDP
l_002 PROC
    mov eax, 2
    jmp winmm_lazy
l_002 ENDP
p_003 PROC ; DefDriverProc
    jmp QWORD PTR [winmm_slots + 24]
p_003 ENDP
l_003 PROC
    mov eax, 3
    jmp winmm_lazy
l_003 ENDP
p_004 PROC ; DriverCallback
    jmp QWORD PTR [winmm_slots + 32]
p_004 ENDP
l_004 PROC
    mov eax, 4
    jmp winmm_lazy
l_004 ENDP
p_005 PROC ; DrvGetModuleHandle
    jmp QWORD PTR [winmm_slots + 40]
p_005 ENDP
l_005 PROC
    mov eax, 5
    jmp winmm_lazy
l_005 ENDP
p_006 PROC ; GetDriverModuleHandle
    jmp QWORD PTR [winmm_slots + 48]
p_006 ENDP
l_006 PROC
    mov eax, 6
    jmp winmm_lazy
l_006 ENDP
p_007 PROC ; OpenDriver
    jmp QWORD PTR [winmm_slots + 56]
p_007 ENDP
l_007 PROC
    mov eax, 7
    jmp winmm_lazy
l_007 ENDP
p_008 PROC ; PlaySound
    jmp QWORD PTR [winmm_slots + 64]
p_008 ENDP
l_008 PROC
    mov eax, 8
    jmp winmm_lazy
l_008 ENDP
p_009 PROC ; PlaySoundA
    jmp QWORD PTR [winmm_slots + 72]
p_009 ENDP
l_009 PROC
    mov eax, 9
    jmp winmm_lazy
l_009 ENDP
p_010 PROC ; PlaySoundW
    jmp QWORD PTR [winmm_slots + 80]
p_010 ENDP
l_010 PROC
    mov eax, 10
    jmp winmm_lazy
l_010 ENDP
p_011 PROC ; SendDriverMessage
    jmp QWORD PTR [winmm_slots + 88]
p_011 ENDP
l_011 PROC
    mov eax, 11
    jmp winmm_lazy
l_011 ENDP
p_012 PROC ; WOWAppExit
    jmp QWORD PTR [winmm_slots + 96]
p_012 ENDP
l_012 PROC
    mov eax, 12
    jmp winmm_lazy
l_012 ENDP
p_013 PROC ; auxGetDevCapsA
    jmp QWORD PTR [winmm_slots + 104]
p_013 ENDP
l_013 PROC
    mov eax, 13
    jmp winmm_lazy
l_013 ENDP
p_014 PROC ; auxGetDevCapsW
    jmp QWORD PTR [winmm_slots + 112]
p_014 ENDP
l_014 PROC
    mov eax, 14
    jmp winmm_lazy
l_014 ENDP
p_015 PROC ; auxGetNumDevs
    jmp QWORD PTR [winmm_slots + 120]
p_015 ENDP
l_015 PROC
    mov eax, 15
    jmp winmm_lazy
l_015 ENDP
p_016 PROC ; auxGetVolume
    jmp QWORD PTR [winmm_slots + 128]
p_016 ENDP
l_016 PROC
    mov eax, 16
    jmp winmm_lazy
l_016 ENDP
p_017 PROC ; auxOutMessage
    jmp QWORD PTR [winmm_slots + 136]
p_017 ENDP
l_017 PROC
    mov eax, 17
    jmp winmm_lazy
l_017 ENDP
p_018 PROC ; auxSetVolume
    jmp QWORD PTR [winmm_slots + 144]
p_018 ENDP
l_018 PROC
    mov eax, 18
    jmp winmm_lazy
l_018 ENDP
p_019 PROC ; joyConfigChanged
    jmp QWORD PTR [winmm_slots + 152]
p_019 ENDP
l_019 PROC
    mov eax, 19
    jmp winmm_lazy
l_019 ENDP
p_020 PROC ; joyGetDevCapsA
    jmp QWORD PTR [winmm_slots + 160]
p_020 ENDP
l_020 PROC
    mov eax, 20
    jmp winmm_lazy
l_020 ENDP
p_021 PROC ; joyGetDevCapsW
    jmp QWORD PTR [winmm_slots + 168]
p_021 ENDP
l_021 PROC
    mov eax, 21
    jmp winmm_lazy
l_021 ENDP
p_022 PROC ; joyGetNumDevs
    jmp QWORD PTR [winmm_slots + 176]
p_022 ENDP
l_022 PROC
    mov eax, 22
    jmp winmm_lazy
l_022 ENDP
p_023 PROC ; joyGetPos
    jmp QWORD PTR [winmm_slots + 184]
p_023 ENDP
l_023 PROC
    mov eax, 23
    jmp winmm_lazy
l_023 ENDP
p_024 PROC ; joyGetPosEx
    jmp QWORD PTR [winmm_slots + 192]
p_024 ENDP
l_024 PROC
    mov eax, 24
    jmp winmm_lazy
l_024 ENDP
p_025 PROC ; joyGetThreshold
    jmp QWORD PTR [winmm_slots + 200]
p_025 ENDP
l_025 PROC
    mov eax, 25
    jmp winmm_lazy
l_025 ENDP
p_026 PROC ; joyReleaseCapture
    jmp QWORD PTR [winmm_slots + 208]
p_026 ENDP
l_026 PROC
    mov eax, 26
    jmp winmm_lazy
l_026 ENDP
p_027 PROC ; joySetCapture
    jmp QWORD PTR [winmm_slots + 216]
p_027 ENDP
l_027 PROC
    mov eax, 27
    jmp winmm_lazy
l_027 ENDP
p_028 PROC ; joySetThreshold
    jmp QWORD PTR [winmm_slots + 224]
p_028 ENDP
l_028 PROC
    mov eax, 28
    jmp winmm_lazy
l_028 ENDP
p_029 PROC ; mciDriverNotify
    jmp QWORD PTR [winmm_slots + 232]
p_029 ENDP
l_029 PROC
    mov eax, 29
    jmp winmm_lazy
l_029 ENDP
p_030 PROC ; mciDriverYield
    jmp QWORD PTR [winmm_slots + 240]
p_030 ENDP
l_030 PROC
    mov eax, 30
    jmp winmm_lazy
l_030 ENDP
p_031 PROC ; mciFreeCommandResource
    jmp QWORD PTR [winmm_slots + 248]
p_031 ENDP
l_031 PROC
    mov eax, 31
    jmp winmm_lazy
l_031 ENDP
p_032 PROC ; mciGetCreatorTask
    jmp QWORD PTR [winmm_slots + 256]
p_032 ENDP
l_032 PROC
    mov eax, 32
    jmp winmm_lazy
l_032 ENDP
p_033 PROC ; mciGetDeviceIDA
    jmp QWORD PTR [winmm_slots + 264]
p_033 ENDP
l_033 PROC
    mov eax, 33
    jmp winmm_lazy
l_033 ENDP
p_034 PROC ; mciGetDeviceIDFromElementIDA
    jmp QWORD PTR [winmm_slots + 272]
p_034 ENDP
l_034 PROC
    mov eax, 34
    jmp winmm_lazy
l_034 ENDP
p_035 PROC ; mciGetDeviceIDFromElementIDW
    jmp QWORD PTR [winmm_slots + 280]
p_035 ENDP
l_035 PROC
    mov eax, 35
    jmp winmm_lazy
l_035 ENDP
p_036 PROC ; mciGetDeviceIDW
    jmp QWORD PTR [winmm_slots + 288]
p_036 ENDP
l_036 PROC
    mov eax, 36
    jmp winmm_lazy
l_036 ENDP
p_037 PROC ; mciGetDriverData
    jmp QWORD PTR [winmm_slots + 296]
p_037 ENDP
l_037 PROC
    mov eax, 37
    jmp winmm_lazy
l_037 ENDP
p_038 PROC ; mciGetErrorStringA
    jmp QWORD PTR [winmm_slots + 304]
p_038 ENDP
l_038 PROC
    mov eax, 38
    jmp winmm_lazy
l_038 ENDP
p_039 PROC ; mciGetErrorStringW
    jmp QWORD PTR [winmm_slots + 312]
p_039 ENDP
l_039 PROC
    mov eax, 39
    jmp winmm_lazy
l_039 ENDP
p_040 PROC ; mciGetYieldProc
    jmp QWORD PTR [winmm_slots + 320]
p_040 ENDP
l_040 PROC
    mov eax, 40
    jmp winmm_lazy
l_040 ENDP
p_041 PROC ; mciLoadCommandResource
    jmp QWORD PTR [winmm_slots + 328]
p_041 ENDP
l_041 PROC
    mov eax, 41
    jmp winmm_lazy
l_041 ENDP
p_042 PROC ; mciSendCommandA
    jmp QWORD PTR [winmm_slots + 336]
p_042 ENDP
l_042 PROC
    mov eax, 42
    jmp winmm_lazy
l_042 ENDP
p_043 PROC ; mciSendCommandW
    jmp QWORD PTR [winmm_slots + 344]
p_043 ENDP
l_043 PROC
    mov eax, 43
    jmp winmm_lazy
l_043 ENDP
p_044 PROC ; mciSendStringA
    jmp QWORD PTR [winmm_slots + 352]
p_044 ENDP
l_044 PROC
    mov eax, 44
    jmp winmm_lazy
l_044 ENDP
p_045 PROC ; mciSendStringW
    jmp QWORD PTR [winmm_slots + 360]
p_045 ENDP
l_045 PROC
    mov eax, 45
    jmp winmm_lazy
l_045 ENDP
p_046 PROC ; mciSetDriverData
    jmp QWORD PTR [winmm_slots + 368]
p_046 ENDP
l_046 PROC
    mov eax, 46
    jmp winmm_lazy
l_046 ENDP
p_047 PROC ; mciSetYieldProc
    jmp QWORD PTR [winmm_slots + 376]
p_047 ENDP
l_047 PROC
    mov eax, 47
    jmp winmm_lazy
l_047 ENDP
p_048 PROC ; midiConnect
    jmp QWORD PTR [winmm_slots + 384]
p_048 ENDP
l_048 PROC
    mov eax, 48
    jmp winmm_lazy
l_048 ENDP
p_049 PROC ; midiDisconnect
    jmp QWORD PTR [winmm_slots + 392]
p_049 ENDP
l_049 PROC
    mov eax, 49
    jmp winmm_lazy
l_049 ENDP
p_050 PROC ; midiInAddBuffer
    jmp QWORD PTR [winmm_slots + 400]
p_050 ENDP
l_050 PROC
    mov eax, 50
    jmp winmm_lazy
l_050 ENDP
p_051 PROC ; midiInClose
    jmp QWORD PTR [winmm_slots + 408]
p_051 ENDP
l_051 PROC
    mov eax, 51
    jmp winmm_lazy
l_051 ENDP
p_052 PROC ; midiInGetDevCapsA
    jmp QWORD PTR [winmm_slots + 416]
p_052 ENDP
l_052 PROC
    mov eax, 52
    jmp winmm_lazy
l_052 ENDP
p_053 PROC ; midiInGetDevCapsW
    jmp QWORD PTR [winmm_slots + 424]
p_053 ENDP
l_053 PROC
    mov eax, 53
    jmp winmm_lazy
l_053 ENDP
p_054 PROC ; midiInGetErrorTextA
    jmp QWORD PTR [winmm_slots + 432]
p_054 ENDP
l_054 PROC
    mov eax, 54
    jmp winmm_lazy
l_054 ENDP
p_055 PROC ; midiInGetErrorTextW
    jmp QWORD PTR [winmm_slots + 440]
p_055 ENDP
l_055 PROC
    mov eax, 55
    jmp winmm_lazy
l_055 ENDP
p_056 PROC ; midiInGetID
    jmp QWORD PTR [winmm_slots + 448]
p_056 ENDP
l_056 PROC
    mov eax, 56
    jmp winmm_lazy
l_056 ENDP
p_057 PROC ; midiInGetNumDevs
    jmp QWORD PTR [winmm_slots + 456]
p_057 ENDP
l_057 PROC
    mov eax, 57
    jmp winmm_lazy
l_057 ENDP
p_058 PROC ; midiInMessage
    jmp QWORD PTR [winmm_slots + 464]
p_058 ENDP
l_058 PROC
    mov eax, 58
    jmp winmm_lazy
l_058 ENDP
p_059 PROC ; midiInOpen
    jmp QWORD PTR [winmm_slots + 472]
p_059 ENDP
l_059 PROC
    mov eax, 59
    jmp winmm_lazy
l_059 ENDP
p_060 PROC ; midiInPrepareHeader
    jmp QWORD PTR [winmm_slots + 480]
p_060 ENDP
l_060 PROC
    mov eax, 60
    jmp winmm_lazy
l_060 ENDP
p_061 PROC ; midiInReset
    jmp QWORD PTR [winmm_slots + 488]
p_061 ENDP
l_061 PROC
    mov eax, 61
    jmp winmm_lazy
l_061 ENDP
p_062 PROC ; midiInStart
    jmp QWORD PTR [winmm_slots + 496]
p_062 ENDP
l_062 PROC
    mov eax, 62
    jmp winmm_lazy
l_062 ENDP
p_063 PROC ; midiInStop
    jmp QWORD PTR [winmm_slots + 504]
p_063 ENDP
l_063 PROC
    mov eax, 63
    jmp winmm_lazy
l_063 ENDP
p_064 PROC ; midiInUnprepareHeader
    jmp QWORD PTR [winmm_slots + 512]
p_064 ENDP
l_064 PROC
    mov eax, 64
    jmp winmm_lazy
l_064 ENDP
p_065 PROC ; midiOutCacheDrumPatches
    jmp QWORD PTR [winmm_slots + 520]
p_065 ENDP
l_065 PROC
    mov eax, 65
    jmp winmm_lazy
l_065 ENDP
p_066 PROC ; midiOutCachePatches
    jmp QWORD PTR [winmm_slots + 528]
p_066 ENDP
l_066 PROC
    mov eax, 66
    jmp winmm_lazy
l_066 ENDP
p_067 PROC ; midiOutClose
    jmp QWORD PTR [winmm_slots + 536]
p_067 ENDP
l_067 PROC
    mov eax, 67
    jmp winmm_lazy
l_067 ENDP
p_068 PROC ; midiOutGetDevCapsA
    jmp QWORD PTR [winmm_slots + 544]
p_068 ENDP
l_068 PROC
    mov eax, 68
    jmp winmm_lazy
l_068 ENDP
p_069 PROC ; midiOutGetDevCapsW
    jmp QWORD PTR [winmm_slots + 552]
p_069 ENDP
l_069 PROC
    mov eax, 69
    jmp winmm_lazy
l_069 ENDP
p_070 PROC ; midiOutGetErrorTextA
    jmp QWORD PTR [winmm_slots + 560]
p_070 ENDP
l_070 PROC
    mov eax, 70
    jmp winmm_lazy
l_070 ENDP
p_071 PROC ; midiOutGetErrorTextW
    jmp QWORD PTR [winmm_slots + 568]
p_071 ENDP
l_071 PROC
    mov eax, 71
    jmp winmm_lazy
l_071 ENDP
p_072 PROC ; midiOutGetID
    jmp QWORD PTR [winmm_slots + 576]
p_072 ENDP
l_072 PROC
    mov eax, 72
    jmp winmm_lazy
l_072 ENDP
p_073 PROC ; midiOutGetNumDevs
    jmp QWORD PTR [winmm_slots + 584]
p_073 ENDP
l_073 PROC
    mov eax, 73
    jmp winmm_lazy
l_073 ENDP
p_074 PROC ; midiOutGetVolume
    jmp QWORD PTR [winmm_slots + 592]
p_074 ENDP
l_074 PROC
    mov eax, 74
    jmp winmm_lazy
l_074 ENDP
p_075 PROC ; midiOutLongMsg
    jmp QWORD PTR [winmm_slots + 600]
p_075 ENDP
l_075 PROC
    mov eax, 75
    jmp winmm_lazy
l_075 ENDP
p_076 PROC ; midiOutMessage
    jmp QWORD PTR [winmm_slots + 608]
p_076 ENDP
l_076 PROC
    mov eax, 76
    jmp winmm_lazy
l_076 ENDP
p_077 PROC ; midiOutOpen
    jmp QWORD PTR [winmm_slots + 616]
p_077 ENDP
l_077 PROC
    mov eax, 77
    jmp winmm_lazy
l_077 ENDP
p_078 PROC ; midiOutPrepareHeader
    jmp QWORD PTR [winmm_slots + 624]
p_078 ENDP
l_078 PROC
    mov eax, 78
    jmp winmm_lazy
l_078 ENDP
p_079 PROC ; midiOutReset
    jmp QWORD PTR [winmm_slots + 632]
p_079 ENDP
l_079 PROC
    mov eax, 79
    jmp winmm_lazy
l_079 ENDP
p_080 PROC ; midiOutSetVolume
    jmp QWORD PTR [winmm_slots + 640]
p_080 ENDP
l_080 PROC
    mov eax, 80
    jmp winmm_lazy
l_080 ENDP
p_081 PROC ; midiOutShortMsg
    jmp QWORD PTR [winmm_slots + 648]
p_081 ENDP
l_081 PROC
    mov eax, 81
    jmp winmm_lazy
l_081 ENDP
p_082 PROC ; midiOutUnprepareHeader
    jmp QWORD PTR [winmm_slots + 656]
p_082 ENDP
l_082 PROC
    mov eax, 82
    jmp winmm_lazy
l_082 ENDP
p_083 PROC ; midiStreamClose
    jmp QWORD PTR [winmm_slots + 664]
p_083 ENDP
l_083 PROC
    mov eax, 83
    jmp winmm_lazy
l_083 ENDP
p_084 PROC ; midiStreamOpen
    jmp QWORD PTR [winmm_slots + 672]
p_084 ENDP
l_084 PROC
    mov eax, 84
    jmp winmm_lazy
l_084 ENDP
p_085 PROC ; midiStreamOut
    jmp QWORD PTR [winmm_slots + 680]
p_085 ENDP
l_085 PROC
    mov eax, 85
    jmp winmm_lazy
l_085 ENDP
p_086 PROC ; midiStreamPause
    jmp QWORD PTR [winmm_slots + 688]
p_086 ENDP
l_086 PROC
    mov eax, 86
    jmp winmm_lazy
l_086 ENDP
p_087 PROC ; midiStreamPosition
    jmp QWORD PTR [winmm_slots + 696]
p_087 ENDP
l_087 PROC
    mov eax, 87
    jmp winmm_lazy
l_087 ENDP
p_088 PROC ; midiStreamProperty
    jmp QWORD PTR [winmm_slots + 704]
p_088 ENDP
l_088 PROC
    mov eax, 88
    jmp winmm_lazy
l_088 ENDP
p_089 PROC ; midiStreamRestart
    jmp QWORD PTR [winmm_slots + 712]
p_089 ENDP
l_089 PROC
    mov eax, 89
    jmp winmm_lazy
l_089 ENDP
p_090 PROC ; midiStreamStop
    jmp QWORD PTR [winmm_slots + 720]
p_090 ENDP
l_090 PROC
    mov eax, 90
    jmp winmm_lazy
l_090 ENDP
p_091 PROC ; mixerClose
    jmp QWORD PTR [winmm_slots + 728]
p_091 ENDP
l_091 PROC
    mov eax, 91
    jmp winmm_lazy
l_091 ENDP
p_092 PROC ; mixerGetControlDetailsA
    jmp QWORD PTR [winmm_slots + 736]
p_092 ENDP
l_092 PROC
    mov eax, 92
    jmp winmm_lazy
l_092 ENDP
p_093 PROC ; mixerGetControlDetailsW
    jmp QWORD PTR [winmm_slots + 744]
p_093 ENDP
l_093 PROC
    mov eax, 93
    jmp winmm_lazy
l_093 ENDP
p_094 PROC ; mixerGetDevCapsA
    jmp QWORD PTR [winmm_slots + 752]
p_094 ENDP
l_094 PROC
    mov eax, 94
    jmp winmm_lazy
l_094 ENDP
p_095 PROC ; mixerGetDevCapsW
    jmp QWORD PTR [winmm_slots + 760]
p_095 ENDP
l_095 PROC
    mov eax, 95
    jmp winmm_lazy
l_095 ENDP
p_096 PROC ; mixerGetID
    jmp QWORD PTR [winmm_slots + 768]
p_096 ENDP
l_096 PROC
    mov eax, 96
    jmp winmm_lazy
l_096 ENDP
p_097 PROC ; mixerGetLineControlsA
    jmp QWORD PTR [winmm_slots + 776]
p_097 ENDP
l_097 PROC
    mov eax, 97
    jmp winmm_lazy
l_097 ENDP
p_098 PROC ; mixerGetLineControlsW
    jmp QWORD PTR [winmm_slots + 784]
p_098 ENDP
l_098 PROC
    mov eax, 98
    jmp winmm_lazy
l_098 ENDP
p_099 PROC ; mixerGetLineInfoA
    jmp QWORD PTR [winmm_slots + 792]
p_099 ENDP
l_099 PROC
    mov eax, 99
    jmp winmm_lazy
l_099 ENDP
p_100 PROC ; mixerGetLineInfoW
    jmp QWORD PTR [winmm_slots + 800]
p_100 ENDP
l_100 PROC
    mov eax, 100
    jmp winmm_lazy
l_100 ENDP
p_101 PROC ; mixerGetNumDevs
    jmp QWORD PTR [winmm_slots + 808]
p_101 ENDP
l_101 PROC
    mov eax, 101
    jmp winmm_lazy
l_101 ENDP
p_102 PROC ; mixerMessage
    jmp QWORD PTR [winmm_slots + 816]
p_102 ENDP
l_102 PROC
    mov eax, 102
    jmp winmm_lazy
l_102 ENDP
p_103 PROC ; mixerOpen
    jmp QWORD PTR [winmm_slots + 824]
p_103 ENDP
l_103 PROC
    mov eax, 103
    jmp winmm_lazy
l_103 ENDP
p_104 PROC ; mixerSetControlDetails
    jmp QWORD PTR [winmm_slots + 832]
p_104 ENDP
l_104 PROC
    mov eax, 104
    jmp winmm_lazy
l_104 ENDP
p_105 PROC ; mmDrvInstall
    jmp QWORD PTR [winmm_slots + 840]
p_105 ENDP
l_105 PROC
    mov eax, 105
    jmp winmm_lazy
l_105 ENDP
p_106 PROC ; mmGetCurrentTask
    jmp QWORD PTR [winmm_slots + 848]
p_106 ENDP
l_106 PROC
    mov eax, 106
    jmp winmm_lazy
l_106 ENDP
p_107 PROC ; mmTaskBlock
    jmp QWORD PTR [winmm_slots + 856]
p_107 ENDP
l_107 PROC
    mov eax, 107
    jmp winmm_lazy
l_107 ENDP
p_108 PROC ; mmTaskCreate
    jmp QWORD PTR [winmm_slots + 864]
p_108 ENDP
l_108 PROC
    mov eax, 108
    jmp winmm_lazy
l_108 ENDP
p_109 PROC ; mmTaskSignal
    jmp QWORD PTR [winmm_slots + 872]
p_109 ENDP
l_109 PROC
    mov eax, 109
    jmp winmm_lazy
l_109 ENDP
p_110 PROC ; mmTaskYield
    jmp QWORD PTR [winmm_slots + 880]
p_110 ENDP
l_110 PROC
    mov eax, 110
    jmp winmm_lazy
l_110 ENDP
p_111 PROC ; mmioAdvance
    jmp QWORD PTR [winmm_slots + 888]
p_111 ENDP
l_111 PROC
    mov eax, 111
    jmp winmm_lazy
l_111 ENDP
p_112 PROC ; mmioAscend
    jmp QWORD PTR [winmm_slots + 896]
p_112 ENDP
l_112 PROC
    mov eax, 112
    jmp winmm_lazy
l_112 ENDP
p_113 PROC ; mmioClose
    jmp QWORD PTR [winmm_slots + 904]
p_113 ENDP
l_113 PROC
    mov eax, 113
    jmp winmm_lazy
l_113 ENDP
p_114 PROC ; mmioCreateChunk
    jmp QWORD PTR [winmm_slots + 912]
p_114 ENDP
l_114 PROC
    mov eax, 114
    jmp winmm_lazy
l_114 ENDP
p_115 PROC ; mmioDescend
    jmp QWORD PTR [winmm_slots + 920]
p_115 ENDP
l_115 PROC
    mov eax, 115
    jmp winmm_lazy
l_115 ENDP
p_116 PROC ; mmioFlush
    jmp QWORD PTR [winmm_slots + 928]
p_116 ENDP
l_116 PROC
    mov eax, 116
    jmp winmm_lazy
l_116 ENDP
p_117 PROC ; mmioGetInfo
    jmp QWORD PTR [winmm_slots + 936]
p_117 ENDP
l_117 PROC
    mov eax, 117
    jmp winmm_lazy
l_117 ENDP
p_118 PROC ; mmioInstallIOProcA
    jmp QWORD PTR [winmm_slots + 944]
p_118 ENDP
l_118 PROC
    mov eax, 118
    jmp winmm_lazy
l_118 ENDP
p_119 PROC ; mmioInstallIOProcW
    jmp QWORD PTR [winmm_slots + 952]
p_119 ENDP
l_119 PROC
    mov eax, 119
    jmp winmm_lazy
l_119 ENDP
p_120 PROC ; mmioOpenA
    jmp QWORD PTR [winmm_slots + 960]
p_120 ENDP
l_120 PROC
    mov eax, 120
    jmp winmm_lazy
l_120 ENDP
p_121 PROC ; mmioOpenW
    jmp QWORD PTR [winmm_slots + 968]
p_121 ENDP
l_121 PROC
    mov eax, 121
    jmp winmm_lazy
l_121 ENDP
p_122 PROC ; mmioRead
    jmp QWORD PTR [winmm_slots + 976]
p_122 ENDP
l_122 PROC
    mov eax, 122
    jmp winmm_lazy
l_122 ENDP
p_123 PROC ; mmioRenameA
    jmp QWORD PTR [winmm_slots + 984]
p_123 ENDP
l_123 PROC
    mov eax, 123
    jmp winmm_lazy
l_123 ENDP
p_124 PROC ; mmioRenameW
    jmp QWORD PTR [winmm_slots + 992]
p_124 ENDP
l_124 PROC
    mov eax, 124
    jmp winmm_lazy
l_124 ENDP
p_125 PROC ; mmioSeek
    jmp QWORD PTR [winmm_slots + 1000]
p_125 ENDP
l_125 PROC
    mov eax, 125
    jmp winmm_lazy
l_125 ENDP
p_126 PROC ; mmioSendMessage
    jmp QWORD PTR [winmm_slots + 1008]
p_126 ENDP
l_126 PROC
    mov eax, 126
    jmp winmm_lazy
l_126 ENDP
p_127 PROC ; mmioSetBuffer
    jmp QWORD PTR [winmm_slots + 1016]
p_127 ENDP
l_127 PROC
    mov eax, 127
    jmp winmm_lazy
l_127 ENDP
p_128 PROC ; mmioSetInfo
    jmp QWORD PTR [winmm_slots + 1024]
p_128 ENDP
l_128 PROC
    mov eax, 128
    jmp winmm_lazy
l_128 ENDP
p_129 PROC ; mmioStringToFOURCCA
    jmp QWORD PTR [winmm_slots + 1032]
p_129 ENDP
l_129 PROC
    mov eax, 129
    jmp winmm_lazy
l_129 ENDP
p_130 PROC ; mmioStringToFOURCCW
    jmp QWORD PTR [winmm_slots + 1040]
p_130 ENDP
l_130 PROC
    mov eax, 130
    jmp winmm_lazy
l_130 ENDP
p_131 PROC ; mmioWrite
    jmp QWORD PTR [winmm_slots + 1048]
p_131 ENDP
l_131 PROC
    mov eax, 131
    jmp winmm_lazy
l_131 ENDP
p_132 PROC ; mmsystemGetVersion
    jmp QWORD PTR [winmm_slots + 1056]
p_132 ENDP
l_132 PROC
    mov eax, 132
    jmp winmm_lazy
l_132 ENDP
p_133 PROC ; sndPlaySoundA
    jmp QWORD PTR [winmm_slots + 1064]
p_133 ENDP
l_133 PROC
    mov eax, 133
    jmp winmm_lazy
l_133 ENDP
p_134 PROC ; sndPlaySoundW
    jmp QWORD PTR [winmm_slots + 1072]
p_134 ENDP
l_134 PROC
    mov eax, 134
    jmp winmm_lazy
l_134 ENDP
p_135 PROC ; timeBeginPeriod
    jmp QWORD PTR [winmm_slots + 1080]
p_135 ENDP
l_135 PROC
    mov eax, 135
    jmp winmm_lazy
l_135 ENDP
p_136 PROC ; timeEndPeriod
    jmp QWORD PTR [winmm_slots + 1088]
p_136 ENDP
l_136 PROC
    mov eax, 136
    jmp winmm_lazy
l_136 ENDP
p_137 PROC ; timeGetDevCaps
    jmp QWORD PTR [winmm_slots + 1096]
p_137 ENDP
l_137 PROC
    mov eax, 137
    jmp winmm_lazy
l_137 ENDP
p_138 PROC ; timeGetSystemTime
    jmp QWORD PTR [winmm_slots + 1104]
p_138 ENDP
l_138 PROC
    mov eax, 138
    jmp winmm_lazy
l_138 ENDP
p_139 PROC ; timeGetTime
    jmp QWORD PTR [winmm_slots + 1112]
p_139 ENDP
l_139 PROC
    mov eax, 139
    jmp winmm_lazy
l_139 ENDP
p_140 PROC ; timeKillEvent
    jmp QWORD PTR [winmm_slots + 1120]
p_140 ENDP
l_140 PROC
    mov eax, 140
    jmp winmm_lazy
l_140 ENDP
p_141 PROC ; timeSetEvent
    jmp QWORD PTR [winmm_slots + 1128]
p_141 ENDP
l_141 PROC
    mov eax, 141
    jmp winmm_lazy
l_141 ENDP
p_142 PROC ; waveInAddBuffer
    jmp QWORD PTR [winmm_slots + 1136]
p_142 ENDP
l_142 PROC
    mov eax, 142
    jmp winmm_lazy
l_142 ENDP
p_143 PROC ; waveInClose
    jmp QWORD PTR [winmm_slots + 1144]
p_143 ENDP
l_143 PROC
    mov eax, 143
    jmp winmm_lazy
l_143 ENDP
p_144 PROC ; waveInGetDevCapsA
    jmp QWORD PTR [winmm_slots + 1152]
p_144 ENDP
l_144 PROC
    mov eax, 144
    jmp winmm_lazy
l_144 ENDP
p_145 PROC ; waveInGetDevCapsW
    jmp QWORD PTR [winmm_slots + 1160]
p_145 ENDP
l_145 PROC
    mov eax, 145
    jmp winmm_lazy
l_145 ENDP
p_146 PROC ; waveInGetErrorTextA
    jmp QWORD PTR [winmm_slots + 1168]
p_146 ENDP
l_146 PROC
    mov eax, 146
    jmp winmm_lazy
l_146 ENDP
p_147 PROC ; waveInGetErrorTextW
    jmp QWORD PTR [winmm_slots + 1176]
p_147 ENDP
l_147 PROC
    mov eax, 147
    jmp winmm_lazy
l_147 ENDP
p_148 PROC ; waveInGetID
    jmp QWORD PTR [winmm_slots + 1184]
p_148 ENDP
l_148 PROC
    mov eax, 148
    jmp winmm_lazy
l_148 ENDP
p_149 PROC ; waveInGetNumDevs
    jmp QWORD PTR [winmm_slots + 1192]
p_149 ENDP
l_149 PROC
    mov eax, 149
    jmp winmm_lazy
l_149 ENDP
p_150 PROC ; waveInGetPosition
    jmp QWORD PTR [winmm_slots + 1200]
p_150 ENDP
l_150 PROC
    mov eax, 150
    jmp winmm_lazy
l_150 ENDP
p_151 PROC ; waveInMessage
    jmp QWORD PTR [winmm_slots + 1208]
p_151 ENDP
l_151 PROC
    mov eax, 151
    jmp winmm_lazy
l_151 ENDP
p_152 PROC ; waveInOpen
    jmp QWORD PTR [winmm_slots + 1216]
p_152 ENDP
l_152 PROC
    mov eax, 152
    jmp winmm_lazy
l_152 ENDP
p_153 PROC ; waveInPrepareHeader
    jmp QWORD PTR [winmm_slots + 1224]
p_153 ENDP
l_153 PROC
    mov eax, 153
    jmp winmm_lazy
l_153 ENDP
p_154 PROC ; waveInReset
    jmp QWORD PTR [winmm_slots + 1232]
p_154 ENDP
l_154 PROC
    mov eax, 154
    jmp winmm_lazy
l_154 ENDP
p_155 PROC ; waveInStart
    jmp QWORD PTR [winmm_slots + 1240]
p_155 ENDP
l_155 PROC
    mov eax, 155
    jmp winmm_lazy
l_155 ENDP
p_156 PROC ; waveInStop
    jmp QWORD PTR [winmm_slots + 1248]
p_156 ENDP
l_156 PROC
    mov eax, 156
    jmp winmm_lazy
l_156 ENDP
p_157 PROC ; waveInUnprepareHeader
    jmp QWORD PTR [winmm_slots + 1256]
p_157 ENDP
l_157 PROC
    mov eax, 157
    jmp winmm_lazy
l_157 ENDP
p_158 PROC ; waveOutBreakLoop
    jmp QWORD PTR [winmm_slots + 1264]
p_158 ENDP
l_158 PROC
    mov eax, 158
    jmp winmm_lazy
l_158 ENDP
p_159 PROC ; waveOutClose
    jmp QWORD PTR [winmm_slots + 1272]
p_159 ENDP
l_159 PROC
    mov eax, 159
    jmp winmm_lazy
l_159 ENDP
p_160 PROC ; waveOutGetDevCapsA
    jmp QWORD PTR [winmm_slots + 1280]
p_160 ENDP
l_160 PROC
    mov eax, 160
    jmp winmm_lazy
l_160 ENDP
p_161 PROC ; waveOutGetDevCapsW
    jmp QWORD PTR [winmm_slots + 1288]
p_161 ENDP
l_161 PROC
    mov eax, 161
    jmp winmm_lazy
l_161 ENDP
p_162 PROC ; waveOutGetErrorTextA
    jmp QWORD PTR [winmm_slots + 1296]
p_162 ENDP
l_162 PROC
    mov eax, 162
    jmp winmm_lazy
l_162 ENDP
p_163 PROC ; waveOutGetErrorTextW
    jmp QWORD PTR [winmm_slots + 1304]
p_163 ENDP
l_163 PROC
    mov eax, 163
    jmp winmm_lazy
l_163 ENDP
p_164 PROC ; waveOutGetID
    jmp QWORD PTR [winmm_slots + 1312]
p_164 ENDP
l_164 PROC
    mov eax, 164
    jmp winmm_lazy
l_164 ENDP
p_165 PROC ; waveOutGetNumDevs
    jmp QWORD PTR [winmm_slots + 1320]
p_165 ENDP
l_165 PROC
    mov eax, 165
    jmp winmm_lazy
l_165 ENDP
p_166 PROC ; waveOutGetPitch
    jmp QWORD PTR [winmm_slots + 1328]
p_166 ENDP
l_166 PROC
    mov eax, 166
    jmp winmm_lazy
l_166 ENDP
p_167 PROC ; waveOutGetPlaybackRate
    jmp QWORD PTR [winmm_slots + 1336]
p_167 ENDP
l_167 PROC
    mov eax, 167
    jmp winmm_lazy
l_167 ENDP
p_168 PROC ; waveOutGetPosition
    jmp QWORD PTR [winmm_slots + 1344]
p_168 ENDP
l_168 PROC
    mov eax, 168
    jmp winmm_lazy
l_168 ENDP
p_169 PROC ; waveOutGetVolume
    jmp QWORD PTR [winmm_slots + 1352]
p_169 ENDP
l_169 PROC
    mov eax, 169
    jmp winmm_lazy
l_169 ENDP
p_170 PROC ; waveOutMessage
    jmp QWORD PTR [winmm_slots + 1360]
p_170 ENDP
l_170 PROC
    mov eax, 170
    jmp winmm_lazy
l_170 ENDP
p_171 PROC ; waveOutOpen
    jmp QWORD PTR [winmm_slots + 1368]
p_171 ENDP
l_171 PROC
    mov eax, 171
    jmp winmm_lazy
l_171 ENDP
p_172 PROC ; waveOutPause
    jmp QWORD PTR [winmm_slots + 1376]
p_172 ENDP
l_172 PROC
    mov eax, 172
    jmp winmm_lazy
l_172 ENDP
p_173 PROC ; waveOutPrepareHeader
    jmp QWORD PTR [winmm_slots + 1384]
p_173 ENDP
l_173 PROC
    mov eax, 173
    jmp winmm_lazy
l_173 ENDP
p_174 PROC ; waveOutReset
    jmp QWORD PTR [winmm_slots + 1392]
p_174 ENDP
l_174 PROC
    mov eax, 174
    jmp winmm_lazy
l_174 ENDP
p_175 PROC ; waveOutRestart
    jmp QWORD PTR [winmm_slots + 1400]
p_175 ENDP
l_175 PROC
    mov eax, 175
    jmp winmm_lazy
l_175 ENDP
p_176 PROC ; waveOutSetPitch
    jmp QWORD PTR [winmm_slots + 1408]
p_176 ENDP
l_176 PROC
    mov eax, 176
    jmp winmm_lazy
l_176 ENDP
p_177 PROC ; waveOutSetPlaybackRate
    jmp QWORD PTR [winmm_slots + 1416]
p_177 ENDP
l_177 PROC
    mov eax, 177
    jmp winmm_lazy
l_177 ENDP
p_178 PROC ; waveOutSetVolume
    jmp QWORD PTR [winmm_slots + 1424]
p_178 ENDP
l_178 PROC
    mov eax, 178
    jmp winmm_lazy
l_178 ENDP
p_179 PROC ; waveOutUnprepareHeader
    jmp QWORD PTR [winmm_slots + 1432]
p_179 ENDP
l_179 PROC
    mov eax, 179
    jmp winmm_lazy
l_179 ENDP
p_180 PROC ; waveOutWrite
    jmp QWORD PTR [winmm_slots + 1440]
p_180 ENDP
l_180 PROC
    mov eax, 180
    jmp winmm_lazy
l_180 ENDP
END
