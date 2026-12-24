'use strict';
// IW5 (MW3 2011) script VM instruction set, as found in the 64-bit PC build.
// Operand kinds:
//   u8 u16 i32 f32 vec   plain values in the code
//   str istr             2-byte slot in the code, text in the string data
//   anim                 8-byte slot in the code (4 on the old 32-bit build), tree + anim name in the string data
//   tree                 1-byte slot in the code, tree name in the string data
//   field                u16 token id; ids above MAX_TOKEN carry (u16 id, text if 0) in the string data
//   local far            24-bit slot: function in this file / in another file
//   func meth            u16 builtin id
//   argc                 u8 argument count
//   jf jb ja sw          jump targets: i16 forward, u16 back, i32, switch (i32)
//   table                switch table
const T = [
  ['End'], ['Return'], ['GetByte', 'u8'], ['GetNegByte', 'u8'], ['GetUnsignedShort', 'u16'],
  ['GetNegUnsignedShort', 'u16'], ['GetInteger', 'i32'], ['GetBuiltinFunction', 'func'], ['GetBuiltinMethod', 'meth'], ['GetFloat', 'f32'],
  ['GetString', 'str'], ['GetUndefined'], ['GetZero'], ['WaittillFrameEnd'], ['CreateLocalVariable', 'u8'],
  ['RemoveLocalVariables', 'u8'], ['EvalLocalVariableCached0'], ['EvalLocalVariableCached1'], ['EvalLocalVariableCached2'], ['EvalLocalVariableCached3'],
  ['EvalLocalVariableCached4'], ['EvalLocalVariableCached5'], ['EvalLocalVariableCached', 'u8'], ['EvalLocalArrayCached', 'u8'], ['EvalArray'],
  ['EvalLocalArrayRefCached0'], ['EvalNewLocalArrayRefCached0', 'u8'], ['EvalLocalArrayRefCached', 'u8'], ['EvalArrayRef'], ['ClearArray'],
  ['EmptyArray'], ['AddArray'], ['PreScriptCall'], ['ScriptLocalFunctionCall2', 'local'], ['ScriptLocalFunctionCall', 'local'],
  ['ScriptLocalMethodCall', 'local'], ['ScriptLocalThreadCall', 'local', 'argc'], ['ScriptLocalChildThreadCall', 'local', 'argc'],
  ['ScriptLocalMethodThreadCall', 'local', 'argc'], ['ScriptLocalMethodChildThreadCall', 'local', 'argc'],
  ['ScriptFarFunctionCall2', 'far'], ['ScriptFarFunctionCall', 'far'], ['ScriptFarMethodCall', 'far'],
  ['ScriptFarThreadCall', 'far', 'argc'], ['ScriptFarChildThreadCall', 'far', 'argc'], ['ScriptFarMethodThreadCall', 'far', 'argc'], ['ScriptFarMethodChildThreadCall', 'far', 'argc'],
  ['ScriptFunctionCallPointer'], ['ScriptMethodCallPointer'], ['ScriptThreadCallPointer', 'argc'], ['ScriptChildThreadCallPointer', 'argc'],
  ['ScriptMethodThreadCallPointer', 'argc'], ['ScriptMethodChildThreadCallPointer', 'argc'], ['CallBuiltinPointer', 'argc'], ['CallBuiltinMethodPointer', 'argc'],
  ['GetIString', 'istr'], ['GetVector', 'vec'], ['GetLevelObject'], ['GetAnimObject'], ['GetSelf'],
  ['GetThisthread'], ['GetLevel'], ['GetGame'], ['GetAnim'], ['GetAnimation', 'anim'],
  ['GetGameRef'], ['Inc'], ['Dec'], ['BitOr'], ['JumpOnFalseExpr', 'jf'],
  ['BitExOr'], ['BitAnd'], ['Equality'], ['Inequality'], ['Less'],
  ['Greater'], ['JumpOnTrueExpr', 'jf'], ['LessEqual'], ['JumpBack', 'jb'], ['WaittillMatch2'],
  ['Waittill'], ['Notify'], ['Endon'], ['VoidCodepos'], ['Switch', 'sw'],
  ['EndSwitch', 'table'], ['Vector'], ['JumpOnFalse', 'jf'], ['GreaterEqual'], ['ShiftLeft'],
  ['ShiftRight'], ['Plus'], ['Jump', 'ja'], ['Minus'], ['Multiply'],
  ['Divide'], ['Mod'], ['JumpOnTrue', 'jf'], ['Size'], ['WaittillMatch', 'u8'],
  ['GetLocalFunction', 'local'], ['GetFarFunction', 'far'], ['GetSelfObject'], ['EvalLevelFieldVariable', 'field'], ['EvalAnimFieldVariable', 'field'],
  ['EvalSelfFieldVariable', 'field'], ['EvalFieldVariable', 'field'], ['EvalLevelFieldVariableRef', 'field'], ['EvalAnimFieldVariableRef', 'field'], ['EvalSelfFieldVariableRef', 'field'],
  ['EvalFieldVariableRef', 'field'], ['ClearFieldVariable', 'field'], ['SafeCreateVariableFieldCached', 'u8'], ['SafeSetVariableFieldCached0'], ['SafeSetVariableFieldCached', 'u8'],
  ['SafeSetWaittillVariableFieldCached', 'u8'], ['GetAnimTree', 'tree'], ['ClearParams'], ['CheckClearParams'], ['EvalLocalVariableRefCached0'],
  ['EvalNewLocalVariableRefCached0'], ['EvalLocalVariableRefCached', 'u8'], ['SetLevelFieldVariableField', 'field'], ['SetVariableField'], ['ClearVariableField'],
  ['SetAnimFieldVariableField', 'field'], ['SetSelfFieldVariableField', 'field'], ['SetLocalVariableFieldCached0'], ['SetNewLocalVariableFieldCached0', 'u8'], ['SetLocalVariableFieldCached', 'u8'],
  ['ClearLocalVariableFieldCached', 'u8'], ['ClearLocalVariableFieldCached0'], ['CallBuiltin0', 'func'], ['CallBuiltin1', 'func'], ['CallBuiltin2', 'func'],
  ['CallBuiltin3', 'func'], ['CallBuiltin4', 'func'], ['CallBuiltin5', 'func'], ['CallBuiltin', 'argc', 'func'], ['CallBuiltinMethod0', 'meth'],
  ['CallBuiltinMethod1', 'meth'], ['CallBuiltinMethod2', 'meth'], ['CallBuiltinMethod3', 'meth'], ['CallBuiltinMethod4', 'meth'], ['CallBuiltinMethod5', 'meth'],
  ['CallBuiltinMethod', 'argc', 'meth'], ['Wait'], ['DecTop'], ['CastFieldObject'], ['EvalLocalVariableObjectCached', 'u8'],
  ['CastBool'], ['BoolNot'], ['BoolComplement'],
];
const SIZE = { u8: 1, u16: 2, i32: 4, f32: 4, vec: 12, str: 2, istr: 2, anim: 8, tree: 1, field: 2, local: 3, far: 3, func: 2, meth: 2, argc: 1, jf: 2, jb: 2, ja: 4, sw: 4, table: 2 };
const OPS = T.map(([name, ...args], code) => ({ code, name, args, size: 1 + args.reduce((a, k) => a + SIZE[k], 0) }));
const BY_NAME = new Map(OPS.map(o => [o.name.toLowerCase(), o]));
// A field operand up to this value is a name id; anything above it means "the name is in the string data".
// The game's loader makes the same comparison (cmp ecx,826Ah at RVA 0x25BC65).
const MAX_TOKEN = 0x826A;
module.exports = { OPS, BY_NAME, SIZE, MAX_TOKEN };
