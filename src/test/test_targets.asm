; Functions whose first instructions are awkward to move. Used by test_hook.c.
; They are written so that ml64 picks the encodings named in the comments; test_hook.c checks the first bytes.
EXTERN called_by_target:PROC
EXTERN call_pointer:QWORD
EXTERN target_value:DWORD

PUBLIC t_call_site, t_after_short

.code

t_rip PROC                          ; mov eax,[rip+d32]
    mov eax, target_value
    add eax, ecx
    ret
t_rip ENDP
    ALIGN 16

t_rip_imm PROC                      ; cmp dword ptr [rip+d32],imm8: the operand is relative to the end, behind the imm8
    cmp target_value, 40
    mov eax, 1
    je done
    mov eax, 2
done:
    ret
t_rip_imm ENDP
    ALIGN 16

t_jcc PROC                          ; test ecx,ecx / jz rel8, out of the moved bytes
    test ecx, ecx
    jz SHORT zero
    lea eax, [rcx+100]
    ret
zero:
    mov eax, 7
    ret
t_jcc ENDP
    ALIGN 16

t_loop PROC                         ; xor / add / loop rel8 back to a moved instruction: 1 + 2 + ... + n
    xor eax, eax
again:
    add eax, ecx
    loop again
    ret
t_loop ENDP
    ALIGN 16

t_jrcxz PROC                        ; jrcxz rel8
    jrcxz none
    lea rax, [rcx+rcx]
    ret
none:
    mov eax, 55
    ret
t_jrcxz ENDP
    ALIGN 16

t_jmp_short PROC                    ; jmp rel8 over padding
    jmp SHORT body
    DB 0CCh, 0CCh, 0CCh
body:
    lea eax, [rcx+7]
    ret
t_jmp_short ENDP
    ALIGN 16

t_call PROC FRAME                   ; sub rsp / call rel32
    sub rsp, 28h
    .allocstack 28h
    .endprolog
t_call_site LABEL PROC
    call called_by_target
    add eax, 1
    add rsp, 28h
    ret
t_call ENDP
    ALIGN 16

t_call_ind PROC FRAME               ; sub rsp / call [rip+d32]
    sub rsp, 28h
    .allocstack 28h
    .endprolog
    call call_pointer
    add eax, 2
    add rsp, 28h
    ret
t_call_ind ENDP
    ALIGN 16

t_tail PROC                         ; jmp rel32
    jmp called_by_target
t_tail ENDP
    ALIGN 16

t_import PROC                       ; jmp [rip+d32], like an import thunk
    jmp call_pointer
t_import ENDP
    ALIGN 16

t_tiny PROC                         ; 3 bytes, then padding
    mov al, 9
    ret
    DB 13 DUP (0CCh)
t_tiny ENDP

t_too_short PROC                    ; 3 bytes, then another function
    mov al, 9
    ret
t_after_short LABEL PROC
    mov eax, 3
    ret
t_too_short ENDP
    ALIGN 16

t_branch_in PROC FRAME              ; jumps back to its own byte 2
    .endprolog
    xor eax, eax
back:
    inc eax
    add edx, edx
    cmp eax, ecx
    jb SHORT back
    ret
t_branch_in ENDP
    ALIGN 16

t_loop_entry PROC FRAME             ; a loop that starts at the entry
    .endprolog
    add edx, 1
    mov eax, edx
    dec ecx
    jnz SHORT t_loop_entry
    ret
t_loop_entry ENDP
    ALIGN 16

t_get_rip PROC                      ; call to the next instruction, to read rip
    call next
next:
    pop rax
    ret
t_get_rip ENDP
    ALIGN 16

t_call_rax PROC FRAME               ; the call ends inside the 5 bytes
    push rbx
    .pushreg rbx
    .endprolog
    call rax
    pop rbx
    ret
t_call_rax ENDP

END
