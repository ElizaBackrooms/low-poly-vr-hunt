import JSZip from 'jszip';
import type { BiomeId, BowPhysicsMode, GameConfig, GameModeId } from '../types/game';
import { sanitizeConfig } from '../types/game';

export interface NativeProjectFile {
  path: string;
  category: 'Quest Config' | 'OpenXR & Scene' | 'Core VR Scripts' | 'Build Guide';
  language: string;
  summary: string;
  content: string;
}

export interface BundleValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface BundleValidationReport {
  valid: boolean;
  fileCount: number;
  checks: BundleValidationCheck[];
}

/**
 * Generates the complete, standalone Godot 4.3+ OpenXR native Meta Quest Android APK project
 * configured with the user's sanitized Biome, Game Mode, Bow Physics, and Snap-Turn profile.
 */
export function buildNativeQuestProjectFiles(rawConfig: GameConfig): NativeProjectFile[] {
  const safe = sanitizeConfig(rawConfig);
  const defaultBiome: BiomeId = safe.biome;
  const defaultMode: GameModeId = safe.mode;
  const defaultPhysics: BowPhysicsMode = safe.physics;
  const snapDeg: number = safe.snapTurnDeg;

  return [
    {
      path: 'project.godot',
      category: 'Quest Config',
      language: 'ini',
      summary: 'Godot 4.3+ project manifest with OpenXR enabled and Quest mobile Vulkan settings.',
      content: `; Engine configuration file for Timberline VR (Native Meta Quest Android App)
; Open this folder directly in Godot 4.3+ with the Godot OpenXR Vendors Plugin.

config_version=5

[application]

config/name="Timberline VR"
config/description="Native Meta Quest low-poly first-person bow and arrow hunting game."
run/main_scene="res://scenes/Main.tscn"
config/features=PackedStringArray("4.3", "Mobile")

[rendering]

renderer/rendering_method="mobile"
renderer/rendering_method.mobile="mobile"
anti_aliasing/quality/msaa_3d=2
textures/vram_compression/import_etc2_astc=true

[xr]

openxr/enabled=true
openxr/default_action_map="res://openxr_action_map.tres"
openxr/reference_space=2
openxr/foveation_level=2
openxr/foveation_dynamic=true
shaders/enabled=true
`,
    },
    {
      path: 'export_presets.cfg',
      category: 'Quest Config',
      language: 'ini',
      summary: 'Pre-configured Android ARM64 Meta Quest 2/3/Pro APK export preset.',
      content: `[preset.0]

name="Meta Quest (Android ARM64 APK)"
platform="Android"
runnable=true
dedicated_server=false
custom_features=""
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="build/TimberlineVR-Quest.apk"
encryption_include_filters=""
encryption_exclude_filters=""
encrypt_pck=false
encrypt_directory=false

[preset.0.options]

gradle_build/use_gradle_build=true
gradle_build/min_sdk="29"
gradle_build/target_sdk="32"
architectures/armeabi-v7a=false
architectures/arm64-v8a=true
architectures/x86=false
architectures/x86_64=false
version/code=1
version/name="1.0.0"
package/unique_name="com.timberline.vr"
package/name="Timberline VR"
package/signed=true
xr_features/xr_mode=1
xr_features/enable_meta_plugin=true
meta_xr_features/hand_tracking=0
meta_xr_features/passthrough=0
meta_xr_features/boundary_mode=0
screen/immersive_mode=true
screen/support_small=true
screen/support_normal=true
screen/support_large=true
screen/support_xlarge=true
`,
    },
    {
      path: 'android/build/AndroidManifest.xml',
      category: 'Quest Config',
      language: 'xml',
      summary: 'Meta Quest VR AndroidManifest with com.oculus.intent.category.VR and 6DoF headtracking.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools"
    package="com.timberline.vr"
    android:versionCode="1"
    android:versionName="1.0.0"
    android:installLocation="auto">

    <uses-feature android:name="android.hardware.vulkan.version" android:version="0x401000" android:required="true" />
    <uses-feature android:name="android.hardware.vr.headtracking" android:required="true" android:version="1" />
    <uses-feature android:name="oculus.software.overlay_keyboard" android:required="false" />

    <application
        android:label="Timberline VR"
        android:allowBackup="false"
        android:hasCode="true">

        <meta-data android:name="com.oculus.supportedDevices" android:value="quest2|quest3|questpro" />
        <meta-data android:name="com.oculus.vr.focusaware" android:value="true" />

        <activity
            android:name="com.godot.game.GodotApp"
            android:label="Timberline VR"
            android:theme="@android:style/Theme.Black.NoTitleBar.Fullscreen"
            android:launchMode="singleTask"
            android:screenOrientation="landscape"
            android:excludeFromRecents="false"
            android:exported="true"
            android:configChanges="orientation|keyboardHidden|screenSize|smallestScreenSize|density|keyboard|navigation|screenLayout|uiMode">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
                <category android:name="com.oculus.intent.category.VR" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
    },
    {
      path: 'openxr_action_map.tres',
      category: 'OpenXR & Scene',
      language: 'ini',
      summary: 'Complete OpenXR ActionMap with Meta Quest Touch & Khronos Simple Controller interaction profiles.',
      content: `[gd_resource type="OpenXRActionMap" format=3]

[sub_resource type="OpenXRAction" id="act_aim"]
name = "aim"
localized_name = "Aim Pose"
action_type = 3
toplevel_paths = PackedStringArray("/user/hand/left", "/user/hand/right")

[sub_resource type="OpenXRAction" id="act_trigger"]
name = "trigger_click"
localized_name = "Draw Bowstring"
action_type = 0
toplevel_paths = PackedStringArray("/user/hand/left", "/user/hand/right")

[sub_resource type="OpenXRAction" id="act_grip"]
name = "grip_click"
localized_name = "Grip Bow / Nock"
action_type = 0
toplevel_paths = PackedStringArray("/user/hand/left", "/user/hand/right")

[sub_resource type="OpenXRAction" id="act_stick"]
name = "primary"
localized_name = "Locomotion & Snap Turn"
action_type = 2
toplevel_paths = PackedStringArray("/user/hand/left", "/user/hand/right")

[sub_resource type="OpenXRAction" id="act_by"]
name = "by_button"
localized_name = "Toggle Realistic / Arcade Bow or Biome"
action_type = 0
toplevel_paths = PackedStringArray("/user/hand/left", "/user/hand/right")

[sub_resource type="OpenXRAction" id="act_ax"]
name = "ax_button"
localized_name = "Cycle Game Mode"
action_type = 0
toplevel_paths = PackedStringArray("/user/hand/left", "/user/hand/right")

[sub_resource type="OpenXRAction" id="act_haptic"]
name = "haptic"
localized_name = "Bowstring Haptic Tension"
action_type = 4
toplevel_paths = PackedStringArray("/user/hand/left", "/user/hand/right")

[sub_resource type="OpenXRActionSet" id="set_timberline"]
name = "timberline"
localized_name = "Timberline Archery"
actions = [SubResource("act_aim"), SubResource("act_trigger"), SubResource("act_grip"), SubResource("act_stick"), SubResource("act_by"), SubResource("act_ax"), SubResource("act_haptic")]

[sub_resource type="OpenXRIPBinding" id="bind_touch_aim"]
action = SubResource("act_aim")
paths = PackedStringArray("/user/hand/left/input/aim/pose", "/user/hand/right/input/aim/pose")

[sub_resource type="OpenXRIPBinding" id="bind_touch_trigger"]
action = SubResource("act_trigger")
paths = PackedStringArray("/user/hand/left/input/trigger/value", "/user/hand/right/input/trigger/value")

[sub_resource type="OpenXRIPBinding" id="bind_touch_grip"]
action = SubResource("act_grip")
paths = PackedStringArray("/user/hand/left/input/squeeze/value", "/user/hand/right/input/squeeze/value")

[sub_resource type="OpenXRIPBinding" id="bind_touch_stick"]
action = SubResource("act_stick")
paths = PackedStringArray("/user/hand/left/input/thumbstick", "/user/hand/right/input/thumbstick")

[sub_resource type="OpenXRIPBinding" id="bind_touch_by"]
action = SubResource("act_by")
paths = PackedStringArray("/user/hand/left/input/y/click", "/user/hand/right/input/b/click")

[sub_resource type="OpenXRIPBinding" id="bind_touch_ax"]
action = SubResource("act_ax")
paths = PackedStringArray("/user/hand/left/input/x/click", "/user/hand/right/input/a/click")

[sub_resource type="OpenXRIPBinding" id="bind_touch_haptic"]
action = SubResource("act_haptic")
paths = PackedStringArray("/user/hand/left/output/haptic", "/user/hand/right/output/haptic")

[sub_resource type="OpenXRInteractionProfile" id="profile_oculus_touch"]
interaction_profile_path = "/interaction_profiles/oculus/touch_controller"
bindings = [SubResource("bind_touch_aim"), SubResource("bind_touch_trigger"), SubResource("bind_touch_grip"), SubResource("bind_touch_stick"), SubResource("bind_touch_by"), SubResource("bind_touch_ax"), SubResource("bind_touch_haptic")]

[sub_resource type="OpenXRIPBinding" id="bind_simple_aim"]
action = SubResource("act_aim")
paths = PackedStringArray("/user/hand/left/input/aim/pose", "/user/hand/right/input/aim/pose")

[sub_resource type="OpenXRIPBinding" id="bind_simple_trigger"]
action = SubResource("act_trigger")
paths = PackedStringArray("/user/hand/left/input/select/click", "/user/hand/right/input/select/click")

[sub_resource type="OpenXRIPBinding" id="bind_simple_haptic"]
action = SubResource("act_haptic")
paths = PackedStringArray("/user/hand/left/output/haptic", "/user/hand/right/output/haptic")

[sub_resource type="OpenXRInteractionProfile" id="profile_simple"]
interaction_profile_path = "/interaction_profiles/khr/simple_controller"
bindings = [SubResource("bind_simple_aim"), SubResource("bind_simple_trigger"), SubResource("bind_simple_haptic")]

[resource]
action_sets = [SubResource("set_timberline")]
interaction_profiles = [SubResource("profile_oculus_touch"), SubResource("profile_simple")]
`,
    },
    {
      path: 'scenes/Main.tscn',
      category: 'OpenXR & Scene',
      language: 'ini',
      summary: 'Root VR scene wiring XROrigin3D, Quest Touch hands, BowRig, BiomeWorld, AudioRig, and GameModeDirector.',
      content: `[gd_scene load_steps=7 format=3]

[ext_resource type="Script" path="res://scripts/GameModeDirector.gd" id="1_director"]
[ext_resource type="Script" path="res://scripts/XRVRLocomotion.gd" id="2_loco"]
[ext_resource type="Script" path="res://scripts/BowRig.gd" id="3_bow"]
[ext_resource type="Script" path="res://scripts/BiomeGenerator.gd" id="4_biome"]
[ext_resource type="Script" path="res://scripts/WristHUD.gd" id="5_hud"]
[ext_resource type="Script" path="res://scripts/ProceduralAudio.gd" id="6_audio"]

[node name="Main" type="Node3D"]
script = ExtResource("1_director")
default_biome = "${defaultBiome}"
default_mode = "${defaultMode}"
default_physics = "${defaultPhysics}"

[node name="BiomeWorld" type="Node3D" parent="."]
script = ExtResource("4_biome")

[node name="AudioRig" type="Node" parent="."]
script = ExtResource("6_audio")

[node name="XROrigin3D" type="XROrigin3D" parent="."]
script = ExtResource("2_loco")
snap_turn_degrees = ${snapDeg}.0

[node name="XRCamera3D" type="XRCamera3D" parent="XROrigin3D"]
current = true
far = 280.0

[node name="LeftHand" type="XRController3D" parent="XROrigin3D"]
tracker = &"left_hand"
pose = &"aim"

[node name="BowRig" type="Node3D" parent="XROrigin3D/LeftHand"]
script = ExtResource("3_bow")

[node name="WristHUD" type="Node3D" parent="XROrigin3D/LeftHand"]
transform = Transform3D(1, 0, 0, 0, 0.866, 0.5, 0, -0.5, 0.866, -0.06, 0.04, 0.12)
script = ExtResource("5_hud")

[node name="RightHand" type="XRController3D" parent="XROrigin3D"]
tracker = &"right_hand"
pose = &"aim"

[node name="SunLight" type="DirectionalLight3D" parent="."]
transform = Transform3D(0.82, -0.35, 0.45, 0, 0.79, 0.61, -0.57, -0.5, 0.65, 0, 36, 0)
shadow_enabled = true
`,
    },
    {
      path: 'scripts/XRVRLocomotion.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'OpenXR initialization, left-stick terrain movement, right-stick snap-turn, and controller mode shortcuts.',
      content: `extends XROrigin3D
## Native Meta Quest OpenXR locomotion & controller shortcut rig.

@export var move_speed: float = 4.8
@export var snap_turn_degrees: float = ${snapDeg}.0
@export var playable_radius: float = 70.0

@onready var xr_camera: XRCamera3D = $XRCamera3D
@onready var left_hand: XRController3D = $LeftHand
@onready var right_hand: XRController3D = $RightHand

var _snap_ready: bool = true
var _xr_interface: XRInterface

func _ready() -> void:
\t_xr_interface = XRServer.find_interface("OpenXR")
\tif _xr_interface and _xr_interface.is_initialized():
\t\tget_viewport().use_xr = true
\t\tDisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
\telse:
\t\tpush_warning("OpenXR not initialized; ensure Meta Quest headset or OpenXR runtime is active.")

\tright_hand.button_pressed.connect(_on_right_button)
\tleft_hand.button_pressed.connect(_on_left_button)

func _physics_process(delta: float) -> void:
\tvar move_axis: Vector2 = left_hand.get_vector2("primary")
\tif move_axis.length() > 0.16:
\t\tvar forward := -xr_camera.global_transform.basis.z
\t\tforward.y = 0.0
\t\tif forward.length_squared() > 0.0001:
\t\t\tforward = forward.normalized()
\t\tvar right := xr_camera.global_transform.basis.x
\t\tright.y = 0.0
\t\tif right.length_squared() > 0.0001:
\t\t\tright = right.normalized()

\t\tvar next_pos := global_position + (forward * move_axis.y + right * move_axis.x) * move_speed * delta
\t\tif Vector2(next_pos.x, next_pos.z).length() < playable_radius:
\t\t\tglobal_position.x = next_pos.x
\t\t\tglobal_position.z = next_pos.z

\t# Snap to procedural biome heightfield
\tvar biome_world = get_parent().get_node_or_null("BiomeWorld")
\tif biome_world:
\t\tvar gy: float = biome_world.ground_height_at(global_position.x, global_position.z)
\t\tglobal_position.y = lerpf(global_position.y, gy, clampf(delta * 14.0, 0.0, 1.0))

\t# Right thumbstick discrete snap-turning for Quest VR comfort
\tvar turn_x: float = right_hand.get_vector2("primary").x
\tif absf(turn_x) > 0.65 and _snap_ready:
\t\trotate_y(deg_to_rad(-signf(turn_x) * snap_turn_degrees))
\t\t_snap_ready = false
\telif absf(turn_x) < 0.25:
\t\t_snap_ready = true

func _on_right_button(action_name: String) -> void:
\tvar director = get_parent()
\tif action_name == "by_button" and director.has_method("toggle_bow_physics"):
\t\tdirector.toggle_bow_physics()
\telif action_name == "ax_button" and director.has_method("cycle_game_mode"):
\t\tdirector.cycle_game_mode()

func _on_left_button(action_name: String) -> void:
\tvar director = get_parent()
\tif action_name == "by_button" and director.has_method("toggle_biome"):
\t\tdirector.toggle_biome()
`,
    },
    {
      path: 'scripts/BowRig.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'Two-handed Meta Quest VR recurve bow with flexing limbs, safe look_at, haptics, and Arcade 3D aim arc.',
      content: `extends Node3D
## Two-handed native Meta Quest VR recurve bow with limb flexion, haptics, audio, and Arcade aim arc.

const ArrowSceneScript = preload("res://scripts/ArrowBallistics.gd")
const NOCK_REST_LOCAL := Vector3(-0.025, 0.06, 0.04)

@export var max_draw_distance: float = 0.56
@export var nock_grab_radius: float = 0.24

var upper_pivot: Node3D
var lower_pivot: Node3D
var string_mesh: ImmediateMesh
var string_instance: MeshInstance3D
var nocked_arrow: Node3D
var arc_mesh: ImmediateMesh
var arc_instance: MeshInstance3D

var is_drawing: bool = false
var draw_ratio: float = 0.0
var hold_time: float = 0.0
var last_haptic_step: int = 0

@onready var left_hand: XRController3D = get_parent()
@onready var right_hand: XRController3D = get_parent().get_parent().get_node("RightHand")

func _ready() -> void:
\t_build_low_poly_bow()
\t_build_arcade_arc()
\tright_hand.button_pressed.connect(_on_draw_hand_pressed)
\tright_hand.button_released.connect(_on_draw_hand_released)

func _safe_up_for(dir: Vector3) -> Vector3:
\treturn Vector3.FORWARD if absf(dir.dot(Vector3.UP)) > 0.985 else Vector3.UP

func _reset_nocked_arrow_transform() -> void:
\tif not nocked_arrow:
\t\treturn
\tnocked_arrow.position = NOCK_REST_LOCAL
\tnocked_arrow.rotation = Vector3.ZERO

func _build_low_poly_bow() -> void:
\tvar walnut := StandardMaterial3D.new()
\twalnut.albedo_color = Color("#6E472B")
\twalnut.roughness = 0.74
\tvar brass := StandardMaterial3D.new()
\tbrass.albedo_color = Color("#D4A548")
\tbrass.metallic = 0.85
\tbrass.roughness = 0.28

\tvar riser := MeshInstance3D.new()
\tvar riser_box := BoxMesh.new()
\triser_box.size = Vector3(0.042, 0.34, 0.06)
\triser.mesh = riser_box
\triser.material_override = walnut
\tadd_child(riser)

\tvar sight := MeshInstance3D.new()
\tvar sight_torus := TorusMesh.new()
\tsight_torus.inner_radius = 0.018
\tsight_torus.outer_radius = 0.024
\tsight.mesh = sight_torus
\tsight.position = Vector3(-0.045, 0.11, -0.04)
\tsight.rotation_degrees.x = 90.0
\tsight.material_override = brass
\tadd_child(sight)

\tupper_pivot = Node3D.new()
\tupper_pivot.position = Vector3(0, 0.16, 0)
\tvar u_limb := MeshInstance3D.new()
\tvar limb_box := BoxMesh.new()
\tlimb_box.size = Vector3(0.036, 0.44, 0.024)
\tu_limb.mesh = limb_box
\tu_limb.position = Vector3(0, 0.22, 0.025)
\tu_limb.material_override = walnut
\tupper_pivot.add_child(u_limb)
\tadd_child(upper_pivot)

\tlower_pivot = Node3D.new()
\tlower_pivot.position = Vector3(0, -0.16, 0)
\tvar l_limb := MeshInstance3D.new()
\tl_limb.mesh = limb_box
\tl_limb.position = Vector3(0, -0.22, 0.025)
\tl_limb.material_override = walnut
\tlower_pivot.add_child(l_limb)
\tadd_child(lower_pivot)

\tstring_mesh = ImmediateMesh.new()
\tstring_instance = MeshInstance3D.new()
\tstring_instance.mesh = string_mesh
\tvar s_mat := StandardMaterial3D.new()
\ts_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
\ts_mat.albedo_color = Color("#EAE2D3")
\tstring_instance.material_override = s_mat
\tadd_child(string_instance)

\tnocked_arrow = ArrowSceneScript.create_arrow_visual()
\t_reset_nocked_arrow_transform()
\tadd_child(nocked_arrow)

func _build_arcade_arc() -> void:
\tarc_mesh = ImmediateMesh.new()
\tarc_instance = MeshInstance3D.new()
\tarc_instance.mesh = arc_mesh
\tarc_instance.top_level = true
\tvar mat := StandardMaterial3D.new()
\tmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
\tmat.albedo_color = Color("#FBBF24")
\tarc_instance.material_override = mat
\tadd_child(arc_instance)

func _on_draw_hand_pressed(action_name: String) -> void:
\tif action_name == "trigger_click" or action_name == "grip_click":
\t\tvar nock_world := to_global(Vector3(0, 0.06, 0.08))
\t\tif right_hand.global_position.distance_to(nock_world) <= nock_grab_radius:
\t\t\tis_drawing = true
\t\t\thold_time = 0.0
\t\t\tlast_haptic_step = 0
\t\t\t_reset_nocked_arrow_transform()
\t\t\tnocked_arrow.visible = true
\t\t\tvar audio = get_tree().current_scene.get_node_or_null("AudioRig")
\t\t\tif audio and audio.has_method("play_draw_creak"):
\t\t\t\taudio.play_draw_creak()

func _on_draw_hand_released(action_name: String) -> void:
\tif is_drawing and (action_name == "trigger_click" or action_name == "grip_click"):
\t\t_loose_arrow()

func _process(delta: float) -> void:
\tvar director = get_tree().current_scene
\tvar is_arcade: bool = director.physics_mode == "arcade"

\tif is_drawing:
\t\thold_time += delta
\t\tvar bow_anchor := global_position
\t\tvar pull_vec := bow_anchor - right_hand.global_position
\t\tvar pull_len := pull_vec.length()
\t\tvar speed_mult := 1.45 if is_arcade else 1.0
\t\tdraw_ratio = clampf((pull_len - 0.12) / (max_draw_distance / speed_mult), 0.0, 1.0)

\t\t# Aim arrow along real two-hand vector with vertical up-vector safety guard
\t\tif pull_len > 0.08:
\t\t\tvar aim_dir := pull_vec / pull_len
\t\t\tnocked_arrow.global_position = right_hand.global_position + aim_dir * 0.36
\t\t\tnocked_arrow.look_at(nocked_arrow.global_position + aim_dir, _safe_up_for(aim_dir))

\t\t# Progressive Meta Quest Touch haptic pulses
\t\tvar step := int(draw_ratio * 5.0)
\t\tif step > last_haptic_step:
\t\t\tlast_haptic_step = step
\t\t\tright_hand.trigger_haptic_pulse("haptic", 120.0, 0.25 + draw_ratio * 0.4, 0.04, 0.0)
\t\t\tleft_hand.trigger_haptic_pulse("haptic", 90.0, 0.18 + draw_ratio * 0.25, 0.03, 0.0)

\t\t_update_arcade_preview(is_arcade, director.wind_vector)
\telse:
\t\tdraw_ratio = lerpf(draw_ratio, 0.0, clampf(delta * 18.0, 0.0, 1.0))
\t\tarc_instance.visible = false

\tupper_pivot.rotation.x = draw_ratio * 0.32
\tlower_pivot.rotation.x = -draw_ratio * 0.32
\t_redraw_string()

func _redraw_string() -> void:
\tstring_mesh.clear_surfaces()
\tstring_mesh.surface_begin(Mesh.PRIMITIVE_LINE_STRIP)
\tvar tip_z := 0.055 + draw_ratio * 0.095
\tvar tip_y := 0.58 - draw_ratio * 0.05
\tvar nock_local := to_local(right_hand.global_position) if is_drawing else Vector3(0, 0.06, 0.06)
\tstring_mesh.surface_add_vertex(Vector3(0, tip_y, tip_z))
\tstring_mesh.surface_add_vertex(nock_local)
\tstring_mesh.surface_add_vertex(Vector3(0, -tip_y, tip_z))
\tstring_mesh.surface_end()

func _update_arcade_preview(is_arcade: bool, wind_vec: Vector3) -> void:
\tif not is_arcade or draw_ratio < 0.08:
\t\tarc_instance.visible = false
\t\treturn
\tvar pull_vec := global_position - right_hand.global_position
\tif pull_vec.length_squared() < 0.0025:
\t\tarc_instance.visible = false
\t\treturn

\tarc_instance.visible = true
\tvar origin := global_position
\tvar dir := pull_vec.normalized()
\tvar speed := lerpf(34.0, 74.0, draw_ratio)
\tvar pos := origin
\tvar vel := dir * speed

\tarc_mesh.clear_surfaces()
\tarc_mesh.surface_begin(Mesh.PRIMITIVE_LINE_STRIP)
\tfor i in range(30):
\t\tarc_mesh.surface_add_vertex(pos)
\t\tvel.y += -5.4 * 0.06
\t\tvel += wind_vec * 0.1 * 0.06
\t\tpos += vel * 0.06
\tarc_mesh.surface_end()

func _loose_arrow() -> void:
\tis_drawing = false
\tarc_instance.visible = false
\tif draw_ratio < 0.1:
\t\t_reset_nocked_arrow_transform()
\t\treturn

\tvar director = get_tree().current_scene
\tvar origin := global_position
\tvar pull_vec := global_position - right_hand.global_position
\tvar dir := pull_vec.normalized() if pull_vec.length_squared() > 0.0025 else -global_transform.basis.z
\tvar arrow := ArrowSceneScript.new()
\tdirector.add_child(arrow)
\tarrow.launch(origin, dir, draw_ratio, director.physics_mode, director.wind_vector)

\tright_hand.trigger_haptic_pulse("haptic", 180.0, 0.75, 0.09, 0.0)
\tleft_hand.trigger_haptic_pulse("haptic", 140.0, 0.55, 0.07, 0.0)
\tnocked_arrow.visible = false
\t_reset_nocked_arrow_transform()
\tvar audio = director.get_node_or_null("AudioRig")
\tif audio and audio.has_method("play_release"):
\t\taudio.play_release(draw_ratio)
\tdirector.on_arrow_fired()
`,
    },
    {
      path: 'scripts/ArrowBallistics.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'Realistic (gravity + live wind drift) & Arcade arrow flight with safe look_at and physical target lodging.',
      content: `extends Node3D
class_name BroadheadArrow
## Ballistic arrow with Realistic / Arcade profiles, swept collision, and dynamic target lodging.

var velocity: Vector3 = Vector3.ZERO
var gravity: float = -9.81
var wind_scale: float = 0.65
var wind_vec: Vector3 = Vector3.ZERO
var origin_pos: Vector3 = Vector3.ZERO
var lodged: bool = false
var age: float = 0.0

static func create_arrow_visual() -> Node3D:
\tvar root := Node3D.new()
\tvar shaft := MeshInstance3D.new()
\tvar cyl := CylinderMesh.new()
\tcyl.top_radius = 0.008
\tcyl.bottom_radius = 0.008
\tcyl.height = 0.82
\tshaft.mesh = cyl
\tshaft.rotation_degrees.x = 90.0
\tvar wood := StandardMaterial3D.new()
\twood.albedo_color = Color("#B6895B")
\tshaft.material_override = wood
\troot.add_child(shaft)

\tvar tip := MeshInstance3D.new()
\tvar cone := CylinderMesh.new()
\tcone.top_radius = 0.0
\tcone.bottom_radius = 0.022
\tcone.height = 0.09
\ttip.mesh = cone
\ttip.rotation_degrees.x = -90.0
\ttip.position.z = -0.44
\tvar steel := StandardMaterial3D.new()
\tsteel.albedo_color = Color("#D7E0E8")
\tsteel.metallic = 0.88
\tsteel.roughness = 0.24
\ttip.material_override = steel
\troot.add_child(tip)
\treturn root

func _safe_look_along(vel: Vector3) -> void:
\tif vel.length_squared() <= 0.0004:
\t\treturn
\tvar dir := vel.normalized()
\tvar up := Vector3.FORWARD if absf(dir.dot(Vector3.UP)) > 0.985 else Vector3.UP
\tlook_at(global_position + dir, up)

func launch(origin: Vector3, dir: Vector3, draw_ratio: float, physics_mode: String, wind: Vector3) -> void:
\tadd_child(create_arrow_visual())
\tglobal_position = origin
\torigin_pos = origin
\twind_vec = wind

\tif physics_mode == "arcade":
\t\tgravity = -5.4
\t\twind_scale = 0.1
\t\tvelocity = dir.normalized() * lerpf(34.0, 74.0, draw_ratio)
\telse:
\t\tgravity = -9.81
\t\twind_scale = 0.65
\t\tvelocity = dir.normalized() * lerpf(17.0, 49.0, draw_ratio)

\t_safe_look_along(velocity)

func _physics_process(delta: float) -> void:
\tage += delta
\tif lodged:
\t\tif age > 20.0:
\t\t\tqueue_free()
\t\treturn

\tvar prev_pos := global_position
\tvelocity.y += gravity * delta
\tvelocity += wind_vec * wind_scale * delta
\tvar next_pos := prev_pos + velocity * delta

\tvar space := get_world_3d().direct_space_state
\tvar query := PhysicsRayQueryParameters3D.create(prev_pos, next_pos)
\tvar hit := space.intersect_ray(query)

\tif not hit.is_empty():
\t\tglobal_position = hit["position"]
\t\tlodged = true
\t\tvar dist_m := int(round(origin_pos.distance_to(global_position)))
\t\tvar collider = hit["collider"]
\t\tif collider is Node3D:
\t\t\treparent(collider, true)
\t\tif collider and collider.has_method("on_arrow_hit"):
\t\t\tcollider.on_arrow_hit(global_position, dist_m)
\t\telif collider and collider.get_parent() and collider.get_parent().has_method("on_arrow_hit"):
\t\t\tcollider.get_parent().on_arrow_hit(global_position, dist_m, collider.name == "VitalCollider")
\t\treturn

\tvar biome_world = get_tree().current_scene.get_node_or_null("BiomeWorld")
\tif biome_world:
\t\tvar gy: float = biome_world.ground_height_at(next_pos.x, next_pos.z)
\t\tif next_pos.y <= gy + 0.04:
\t\t\tglobal_position = Vector3(next_pos.x, gy + 0.04, next_pos.z)
\t\t\tlodged = true
\t\t\treturn

\tglobal_position = next_pos
\t_safe_look_along(velocity)
\tif age > 12.0:
\t\tqueue_free()
`,
    },
    {
      path: 'scripts/WildlifeAgent.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'Low-poly Stag, Fox, Boar, Wolf, Bear, and Hawk AI with vital & body hitboxes for Quest VR.',
      content: `extends Node3D
class_name WildlifeAgent
## Articulated low-poly wildlife with vital heart/chest hitbox, grazing/flee/predator AI, and terrain grounding.

var species: String = "stag"
var is_predator: bool = false
var hp: float = 100.0
var move_speed: float = 2.6
var base_points: int = 240
var alive: bool = true
var state: String = "wander"
var wander_target: Vector3 = Vector3.ZERO
var attack_cooldown: float = 0.0
var downed_age: float = 0.0
var orbit_angle: float = 0.0

func configure(species_id: String, spawn_pos: Vector3) -> void:
\tspecies = species_id
\tglobal_position = spawn_pos
\torbit_angle = randf() * TAU
\tmatch species:
\t\t"stag":
\t\t\thp = 100.0; move_speed = 2.7; base_points = 260; is_predator = false
\t\t"fox":
\t\t\thp = 65.0; move_speed = 3.5; base_points = 210; is_predator = false
\t\t"boar":
\t\t\thp = 110.0; move_speed = 2.5; base_points = 230; is_predator = false
\t\t"wolf":
\t\t\thp = 95.0; move_speed = 5.4; base_points = 280; is_predator = true
\t\t"bear":
\t\t\thp = 185.0; move_speed = 4.1; base_points = 420; is_predator = true
\t\t"hawk":
\t\t\thp = 50.0; move_speed = 7.2; base_points = 360; is_predator = false
\t_build_visual_and_hitboxes()
\t_pick_new_wander_target()

func _build_visual_and_hitboxes() -> void:
\tvar palette := {
\t\t"stag": Color("#8B5E3C"),
\t\t"fox": Color("#C95B2B"),
\t\t"boar": Color("#54463D"),
\t\t"wolf": Color("#707B84"),
\t\t"bear": Color("#463327"),
\t\t"hawk": Color("#5E4634"),
\t}
\tvar mat := StandardMaterial3D.new()
\tmat.albedo_color = palette.get(species, Color("#8B5E3C"))
\tmat.roughness = 0.86

\tvar scale_factor := 1.25 if species == "bear" else (1.05 if species == "stag" else 0.72)

\tvar body_mesh := MeshInstance3D.new()
\tvar box := BoxMesh.new()
\tbox.size = Vector3(0.55, 0.58, 1.28) * scale_factor
\tbody_mesh.mesh = box
\tbody_mesh.position = Vector3(0, 0.9 * scale_factor, 0)
\tbody_mesh.material_override = mat
\tadd_child(body_mesh)

\t# Body StaticBody3D collider
\tvar body_col_node := StaticBody3D.new()
\tbody_col_node.name = "BodyCollider"
\tvar body_shape := CollisionShape3D.new()
\tvar b_sphere := SphereShape3D.new()
\tb_sphere.radius = 0.72 * scale_factor
\tbody_shape.shape = b_sphere
\tbody_shape.position = Vector3(0, 0.9 * scale_factor, 0)
\tbody_col_node.add_child(body_shape)
\tadd_child(body_col_node)

\t# Vital chest/heart StaticBody3D collider
\tvar vital_col_node := StaticBody3D.new()
\tvital_col_node.name = "VitalCollider"
\tvar vital_shape := CollisionShape3D.new()
\tvar v_sphere := SphereShape3D.new()
\tv_sphere.radius = 0.34 * scale_factor
\tvital_shape.shape = v_sphere
\tvital_shape.position = Vector3(0, 0.95 * scale_factor, -0.35 * scale_factor)
\tvital_col_node.add_child(vital_shape)
\tadd_child(vital_col_node)

func _pick_new_wander_target() -> void:
\tvar a := randf() * TAU
\tvar r := randf_range(16.0, 56.0)
\twander_target = Vector3(cos(a) * r, 0.0, sin(a) * r)

func on_arrow_hit(_hit_pos: Vector3, dist_m: int, is_vital: bool = false) -> void:
\tif not alive:
\t\treturn
\tvar dmg := 120.0 if is_vital else 58.0
\thp -= dmg
\tvar director = get_tree().current_scene
\tvar audio = director.get_node_or_null("AudioRig")
\tif audio and audio.has_method("play_hit"):
\t\taudio.play_hit(is_vital)

\tif hp <= 0.0:
\t\talive = false
\t\trotation.z = PI * 0.45
\t\tvar pts := int(round(base_points * (1.75 if is_vital else 1.0) + dist_m * 3.5))
\t\tif director and director.has_method("record_trophy"):
\t\t\tdirector.record_trophy(species.capitalize(), dist_m, is_vital, pts, species)
\telse:
\t\tstate = "charge" if is_predator else "flee"

func _physics_process(delta: float) -> void:
\tvar director = get_tree().current_scene
\tvar biome_world = director.get_node_or_null("BiomeWorld")
\tvar xr_origin = director.get_node_or_null("XROrigin3D")

\tif not alive:
\t\tdowned_age += delta
\t\tif species == "hawk" and biome_world:
\t\t\tvar gy: float = biome_world.ground_height_at(global_position.x, global_position.z) + 0.16
\t\t\tif global_position.y > gy:
\t\t\t\tglobal_position.y = maxf(gy, global_position.y - 12.0 * delta)
\t\tif downed_age > 11.0:
\t\t\tqueue_free()
\t\treturn

\tif species == "hawk":
\t\torbit_angle += delta * 0.42
\t\tvar r := 28.0
\t\tvar nx := cos(orbit_angle) * r
\t\tvar nz := sin(orbit_angle) * r
\t\tvar gy: float = biome_world.ground_height_at(nx, nz) if biome_world else 0.0
\t\tglobal_position = Vector3(nx, gy + 15.0 + sin(orbit_angle * 2.0) * 1.8, nz)
\t\treturn

\tvar player_pos: Vector3 = xr_origin.global_position if xr_origin else Vector3.ZERO
\tvar to_player := player_pos - global_position
\tto_player.y = 0.0
\tvar dist_to_player := to_player.length()

\tvar move_dir := Vector3.ZERO
\tvar spd := move_speed
\tif is_predator:
\t\tmove_dir = to_player.normalized() if dist_to_player > 0.1 else Vector3.ZERO
\t\tattack_cooldown = maxf(0.0, attack_cooldown - delta)
\t\tif dist_to_player < 2.3 and attack_cooldown <= 0.0:
\t\t\tattack_cooldown = 1.65
\t\t\tif director.has_method("on_predator_attack"):
\t\t\t\tdirector.on_predator_attack(18 if species == "bear" else 12)
\telse:
\t\tif dist_to_player < 15.0:
\t\t\tstate = "flee"
\t\tif state == "flee":
\t\t\tmove_dir = (-to_player).normalized() if dist_to_player > 0.1 else Vector3.FORWARD
\t\t\tspd = move_speed * 2.1
\t\t\tif dist_to_player > 34.0:
\t\t\t\tstate = "wander"
\t\telse:
\t\t\tvar to_wp := wander_target - global_position
\t\t\tto_wp.y = 0.0
\t\t\tif to_wp.length() < 2.2:
\t\t\t\t_pick_new_wander_target()
\t\t\telse:
\t\t\t\tmove_dir = to_wp.normalized()

\tvar next_pos := global_position + move_dir * spd * delta
\tif Vector2(next_pos.x, next_pos.z).length() < 64.0:
\t\tglobal_position.x = next_pos.x
\t\tglobal_position.z = next_pos.z
\tif biome_world:
\t\tglobal_position.y = biome_world.ground_height_at(global_position.x, global_position.z)
\tif move_dir.length_squared() > 0.01:
\t\trotation.y = atan2(-move_dir.x, -move_dir.z)
`,
    },
    {
      path: 'scripts/RangeTarget.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'Archery Range 15m/30m/50m bullseye bales and oscillating 22m/38m rail targets with radial scoring.',
      content: `extends StaticBody3D
class_name RangeTarget
## Archery range straw bullseye or moving rail target with radial distance scoring.

var label_name: String = "30m Bullseye"
var radius: float = 0.85
var is_moving: bool = false
var origin_x: float = 0.0
var rail_span: float = 7.0
var rail_speed: float = 1.6
var phase: float = 0.0

func configure(target_label: String, pos: Vector3, target_radius: float, moving: bool = false, speed: float = 1.6) -> void:
\tlabel_name = target_label
\tradius = target_radius
\tis_moving = moving
\torigin_x = pos.x
\trail_speed = speed
\tglobal_position = pos
\t_build_visual()

func _build_visual() -> void:
\tvar bale := MeshInstance3D.new()
\tvar cyl := CylinderMesh.new()
\tcyl.top_radius = radius
\tcyl.bottom_radius = radius
\tcyl.height = 0.28
\tbale.mesh = cyl
\tbale.rotation_degrees.x = 90.0
\tvar straw := StandardMaterial3D.new()
\tstraw.albedo_color = Color("#D9B878")
\tstraw.roughness = 0.92
\tbale.material_override = straw
\tadd_child(bale)

\tvar bull := MeshInstance3D.new()
\tvar bcyl := CylinderMesh.new()
\tbcyl.top_radius = radius * 0.28
\tbcyl.bottom_radius = radius * 0.28
\tbcyl.height = 0.30
\tbull.mesh = bcyl
\tbull.rotation_degrees.x = 90.0
\tvar gold := StandardMaterial3D.new()
\tgold.albedo_color = Color("#EAB308")
\tbull.material_override = gold
\tadd_child(bull)

\tvar col := CollisionShape3D.new()
\tvar shape := SphereShape3D.new()
\tshape.radius = radius
\tcol.shape = shape
\tadd_child(col)

func _physics_process(delta: float) -> void:
\tif not is_moving:
\t\treturn
\tphase += delta * rail_speed
\tglobal_position.x = origin_x + sin(phase) * rail_span

func on_arrow_hit(hit_pos: Vector3, dist_m: int) -> void:
\tvar radial := Vector2(hit_pos.x - global_position.x, hit_pos.y - global_position.y).length()
\tvar norm := radial / maxf(radius, 0.1)
\tvar is_bull := norm <= 0.34
\tvar pts := 180 if is_bull else (110 if norm <= 0.68 else 60)
\tvar director = get_tree().current_scene
\tvar audio = director.get_node_or_null("AudioRig")
\tif audio and audio.has_method("play_hit"):
\t\taudio.play_hit(is_bull)
\tif director and director.has_method("record_trophy"):
\t\tdirector.record_trophy(label_name, dist_m, is_bull, pts + dist_m * 2, "target")
`,
    },
    {
      path: 'scripts/ProceduralAudio.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'Synthesized AudioStreamGenerator bow creak, string release twang, and vital hit chime (zero external audio files).',
      content: `extends Node
## Lightweight procedural sound synthesizer for native Quest VR archery feedback.

var _player: AudioStreamPlayer
var _playback: AudioStreamGeneratorPlayback
var _sample_rate: float = 22050.0
var _active_freq: float = 0.0
var _active_env: float = 0.0
var _phase: float = 0.0

func _ready() -> void:
\t_player = AudioStreamPlayer.new()
\tvar gen := AudioStreamGenerator.new()
\tgen.mix_rate = _sample_rate
\tgen.buffer_length = 0.12
\t_player.stream = gen
\tadd_child(_player)
\t_player.play()
\t_playback = _player.get_stream_playback()

func play_draw_creak() -> void:
\t_active_freq = 145.0
\t_active_env = 0.22

func play_release(draw_ratio: float) -> void:
\t_active_freq = lerpf(160.0, 290.0, draw_ratio)
\t_active_env = 0.52

func play_hit(is_vital: bool) -> void:
\t_active_freq = 660.0 if is_vital else 210.0
\t_active_env = 0.48 if is_vital else 0.34

func _process(_delta: float) -> void:
\tif not _playback or _active_env <= 0.002:
\t\treturn
\tvar frames := _playback.get_frames_available()
\tfor i in range(frames):
\t\tvar s := sin(_phase * TAU) * _active_env
\t\t_phase = fmod(_phase + _active_freq / _sample_rate, 1.0)
\t\t_active_env *= 0.9992
\t\t_playback.push_frame(Vector2(s, s))
`,
    },
    {
      path: 'scripts/BiomeGenerator.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'Procedural Golden Autumn Pine Forest & Misty Alpine Winter Ridge terrain, conifers, golden maples, and range lanes.',
      content: `extends Node3D
## Generates flat-shaded low-poly heightfields, MultiMesh forests, hunting stand, and Archery Range targets.

const RangeTargetScript = preload("res://scripts/RangeTarget.gd")

var active_biome: String = "${defaultBiome}"
var active_mode: String = "${defaultMode}"
const PLAYABLE_RADIUS := 72.0

func rebuild(biome: String, mode: String) -> void:
\tactive_biome = biome
\tactive_mode = mode
\tfor child in get_children():
\t\tchild.queue_free()
\t_configure_environment()
\t_build_terrain()
\t_populate_conifers()
\tif active_biome == "autumn":
\t\t_populate_autumn_maples()
\t_build_wind_stakes()
\tif active_mode == "range":
\t\t_build_archery_range()

func ground_height_at(x: float, z: float) -> float:
\tvar dist := Vector2(x, z).length()
\tvar h: float = 0.0
\tif active_biome == "autumn":
\t\th = sin(x * 0.045) * cos(z * 0.04) * 2.2 + sin(x * 0.095 + 1.2) * sin(z * 0.085) * 0.95
\telse:
\t\th = sin(x * 0.052 + 0.5) * cos(z * 0.048) * 3.6 + cos(x * 0.11 - z * 0.09) * 1.35

\tvar spawn_calm := 1.0 - smoothstep(3.0, 14.0, dist)
\th *= (1.0 - spawn_calm * 0.72)

\tif active_mode == "range" and absf(x) < 22.0 and z < 10.0 and z > -64.0:
\t\th = lerpf(h, 0.15, 0.92)
\telif active_mode == "waves" and dist < 14.0:
\t\th += (1.0 - smoothstep(7.0, 14.0, dist)) * 2.4

\t# Natural mountain perimeter rim beyond playable zone
\tif dist > PLAYABLE_RADIUS - 4.0:
\t\tvar rim := clampf((dist - (PLAYABLE_RADIUS - 4.0)) / 52.0, 0.0, 1.0)
\t\tvar peak := 42.0 if active_biome == "winter" else 28.0
\t\th += rim * rim * peak
\treturn h

func _configure_environment() -> void:
\tvar env := Environment.new()
\tenv.background_mode = Environment.BG_SKY
\tvar sky := Sky.new()
\tvar sky_mat := ProceduralSkyMaterial.new()
\tif active_biome == "autumn":
\t\tsky_mat.sky_top_color = Color("#2A4D73")
\t\tsky_mat.sky_horizon_color = Color("#F3C583")
\t\tenv.fog_enabled = true
\t\tenv.fog_light_color = Color("#E4BC84")
\t\tenv.fog_density = 0.0085
\telse:
\t\tsky_mat.sky_top_color = Color("#1E3554")
\t\tsky_mat.sky_horizon_color = Color("#CADAE8")
\t\tenv.fog_enabled = true
\t\tenv.fog_light_color = Color("#B7C9DA")
\t\tenv.fog_density = 0.0115
\tsky.sky_material = sky_mat
\tenv.sky = sky

\tvar we := WorldEnvironment.new()
\twe.environment = env
\tadd_child(we)

func _build_terrain() -> void:
\tvar st := SurfaceTool.new()
\tst.begin(Mesh.PRIMITIVE_TRIANGLES)
\tvar size := 240.0
\tvar segs := 64
\tvar step := size / float(segs)
\tvar half := size * 0.5

\tfor gz in range(segs):
\t\tfor gx in range(segs):
\t\t\tvar x0 := -half + gx * step
\t\t\tvar z0 := -half + gz * step
\t\t\tvar x1 := x0 + step
\t\t\tvar z1 := z0 + step
\t\t\tvar p00 := Vector3(x0, ground_height_at(x0, z0), z0)
\t\t\tvar p10 := Vector3(x1, ground_height_at(x1, z0), z0)
\t\t\tvar p01 := Vector3(x0, ground_height_at(x0, z1), z1)
\t\t\tvar p11 := Vector3(x1, ground_height_at(x1, z1), z1)

\t\t\tvar col := Color("#5F6B3A") if active_biome == "autumn" else Color("#D6E3F0")
\t\t\tif p00.y > 9.0:
\t\t\t\tcol = Color("#635C54") if active_biome == "autumn" else Color("#5D6B7A")

\t\t\tfor v in [p00, p10, p11, p00, p11, p01]:
\t\t\t\tst.set_color(col)
\t\t\t\tst.add_vertex(v)

\tst.generate_normals()
\tvar mesh_inst := MeshInstance3D.new()
\tmesh_inst.mesh = st.commit()
\tvar mat := StandardMaterial3D.new()
\tmat.vertex_color_use_as_albedo = true
\tmat.roughness = 0.88
\tmesh_inst.material_override = mat
\tadd_child(mesh_inst)

func _populate_conifers() -> void:
\tvar mm := MultiMesh.new()
\tmm.transform_format = MultiMesh.TRANSFORM_3D
\tmm.instance_count = 220

\tvar cone := CylinderMesh.new()
\tcone.top_radius = 0.0
\tcone.bottom_radius = 2.1
\tcone.height = 8.4
\tcone.radial_segments = 7
\tmm.mesh = cone

\tvar rng := RandomNumberGenerator.new()
\trng.seed = 104729 if active_biome == "autumn" else 229403
\tfor i in range(mm.instance_count):
\t\tvar a := rng.randf() * TAU
\t\tvar r := 13.0 + pow(rng.randf(), 0.72) * (PLAYABLE_RADIUS + 18.0)
\t\tvar x := cos(a) * r
\t\tvar z := sin(a) * r
\t\tif active_mode == "range" and absf(x) < 18.0 and z < 6.0 and z > -58.0:
\t\t\tx += 24.0 if x >= 0.0 else -24.0
\t\tvar y := ground_height_at(x, z) + 4.0
\t\tvar sc := rng.randf_range(0.82, 1.32)
\t\tvar t := Transform3D(Basis().scaled(Vector3(sc, sc, sc)), Vector3(x, y, z))
\t\tmm.set_instance_transform(i, t)

\tvar mmi := MultiMeshInstance3D.new()
\tmmi.multimesh = mm
\tvar mat := StandardMaterial3D.new()
\tmat.albedo_color = Color("#2F5636") if active_biome == "autumn" else Color("#2E4E56")
\tmat.roughness = 0.86
\tmmi.material_override = mat
\tadd_child(mmi)

func _populate_autumn_maples() -> void:
\tvar mm := MultiMesh.new()
\tmm.transform_format = MultiMesh.TRANSFORM_3D
\tmm.instance_count = 64
\tvar crown := SphereMesh.new()
\tcrown.radius = 2.2
\tcrown.height = 3.8
\tcrown.radial_segments = 7
\tcrown.rings = 4
\tmm.mesh = crown

\tvar rng := RandomNumberGenerator.new()
\trng.seed = 77312
\tfor i in range(mm.instance_count):
\t\tvar a := rng.randf() * TAU
\t\tvar r := 15.0 + rng.randf() * (PLAYABLE_RADIUS - 8.0)
\t\tvar x := cos(a) * r
\t\tvar z := sin(a) * r
\t\tif active_mode == "range" and absf(x) < 18.0 and z < 6.0 and z > -58.0:
\t\t\tx += 26.0
\t\tvar y := ground_height_at(x, z) + 4.6
\t\tmm.set_instance_transform(i, Transform3D(Basis(), Vector3(x, y, z)))

\tvar mmi := MultiMeshInstance3D.new()
\tmmi.multimesh = mm
\tvar mat := StandardMaterial3D.new()
\tmat.albedo_color = Color("#D97706")
\tmat.roughness = 0.84
\tmmi.material_override = mat
\tadd_child(mmi)

func _build_wind_stakes() -> void:
\tvar stake_positions := [Vector2(-6, -12), Vector2(8, -22), Vector2(-10, -34)]
\tfor p in stake_positions:
\t\tvar pole := MeshInstance3D.new()
\t\tvar cyl := CylinderMesh.new()
\t\tcyl.top_radius = 0.05; cyl.bottom_radius = 0.06; cyl.height = 3.2
\t\tpole.mesh = cyl
\t\tvar gy := ground_height_at(p.x, p.y)
\t\tpole.position = Vector3(p.x, gy + 1.6, p.y)
\t\tadd_child(pole)

func _build_archery_range() -> void:
\tvar specs := [
\t\t{"label": "15m Bullseye", "pos": Vector3(-5.0, 0.0, -15.0), "r": 0.78, "moving": false, "spd": 0.0},
\t\t{"label": "30m Bullseye", "pos": Vector3(0.0, 0.0, -30.0), "r": 0.90, "moving": false, "spd": 0.0},
\t\t{"label": "50m Bullseye", "pos": Vector3(6.0, 0.0, -50.0), "r": 1.10, "moving": false, "spd": 0.0},
\t\t{"label": "22m Moving Stag", "pos": Vector3(0.0, 0.0, -22.0), "r": 0.80, "moving": true, "spd": 1.5},
\t\t{"label": "38m Moving Stag", "pos": Vector3(0.0, 0.0, -38.0), "r": 0.92, "moving": true, "spd": 2.1},
\t]
\tfor s in specs:
\t\tvar t := RangeTargetScript.new()
\t\tvar p: Vector3 = s["pos"]
\t\tp.y = ground_height_at(p.x, p.z) + 1.45
\t\tadd_child(t)
\t\tt.configure(s["label"], p, s["r"], s["moving"], s["spd"])
`,
    },
    {
      path: 'scripts/GameModeDirector.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'Orchestrates Free-Roam, Contracts, Predator Waves, and Archery Range plus validated user:// trophy saves.',
      content: `extends Node3D
## Orchestrates all 4 game modes, wildlife spawning, dynamic wind gusts, and on-device Quest trophy saves.

const WildlifeScript = preload("res://scripts/WildlifeAgent.gd")
const SAVE_PATH := "user://timberline_trophies.json"

@export var default_biome: String = "${defaultBiome}"
@export var default_mode: String = "${defaultMode}"
@export var default_physics: String = "${defaultPhysics}"

var biome: String
var mode: String
var physics_mode: String
var wind_vector: Vector3 = Vector3(2.4, 0, 1.1)
var score: int = 0
var arrows_fired: int = 0
var wave_number: int = 1
var player_health: int = 100
var time_remaining: float = 180.0
var trophies: Array = []
var _wind_timer: float = 0.0
var _wildlife_container: Node3D

@onready var biome_world = $BiomeWorld
@onready var wrist_hud = $XROrigin3D/LeftHand/WristHUD

func _ready() -> void:
\tbiome = default_biome
\tmode = default_mode
\tphysics_mode = default_physics
\t_wildlife_container = Node3D.new()
\t_wildlife_container.name = "WildlifeContainer"
\tadd_child(_wildlife_container)
\t_load_trophies()
\t_rebuild_session()

func _rebuild_session() -> void:
\tscore = 0
\twave_number = 1
\tplayer_health = 100
\ttime_remaining = 180.0
\tbiome_world.rebuild(biome, mode)
\t_spawn_mode_wildlife()
\t_sync_hud()

func _clear_wildlife() -> void:
\tfor child in _wildlife_container.get_children():
\t\tchild.queue_free()

func _spawn_mode_wildlife() -> void:
\t_clear_wildlife()
\tif mode == "range":
\t\treturn
\telif mode == "waves":
\t\t_spawn_predator_wave(wave_number)
\telse:
\t\tvar roster := ["stag", "stag", "stag", "fox", "fox", "boar", "boar", "hawk"]
\t\tfor sp in roster:
\t\t\t_spawn_agent(sp, randf_range(22.0, 52.0))

func _spawn_predator_wave(wave: int) -> void:
\tvar wolves := 2 + wave
\tvar bears := 1 if wave >= 2 else 0
\tfor i in range(wolves):
\t\t_spawn_agent("wolf", randf_range(34.0, 52.0))
\tfor j in range(bears):
\t\t_spawn_agent("bear", randf_range(38.0, 54.0))

func _spawn_agent(species_id: String, radius: float) -> void:
\tvar a := randf() * TAU
\tvar x := cos(a) * radius
\tvar z := sin(a) * radius
\tvar gy: float = biome_world.ground_height_at(x, z)
\tvar agent := WildlifeScript.new()
\t_wildlife_container.add_child(agent)
\tagent.configure(species_id, Vector3(x, gy + (15.0 if species_id == "hawk" else 0.0), z))

func _process(delta: float) -> void:
\t_wind_timer += delta
\tif _wind_timer > 9.0:
\t\t_wind_timer = 0.0
\t\tvar mag := randf_range(3.0, 7.6) if biome == "winter" else randf_range(1.2, 4.4)
\t\tvar ang := randf() * TAU
\t\twind_vector = Vector3(cos(ang) * mag, 0.0, sin(ang) * mag)
\t\t_sync_hud()

\tif mode == "contracts" and time_remaining > 0.0:
\t\ttime_remaining = maxf(0.0, time_remaining - delta)
\t\t_sync_hud()
\telif mode == "waves":
\t\tvar alive_preds := 0
\t\tfor child in _wildlife_container.get_children():
\t\t\tif child is WildlifeAgent and child.alive:
\t\t\t\talive_preds += 1
\t\tif alive_preds == 0:
\t\t\twave_number += 1
\t\t\t_spawn_predator_wave(wave_number)
\t\t\t_sync_hud()

func on_predator_attack(dmg: int) -> void:
\tplayer_health = maxi(0, player_health - dmg)
\tif player_health <= 0:
\t\t_rebuild_session()
\telse:
\t\t_sync_hud()

func toggle_bow_physics() -> void:
\tphysics_mode = "arcade" if physics_mode == "realistic" else "realistic"
\t_sync_hud()

func toggle_biome() -> void:
\tbiome = "winter" if biome == "autumn" else "autumn"
\t_rebuild_session()

func cycle_game_mode() -> void:
\tvar modes := ["freeroam", "contracts", "waves", "range"]
\tvar idx := (modes.find(mode) + 1) % modes.size()
\tmode = modes[idx]
\t_rebuild_session()

func on_arrow_fired() -> void:
\tarrows_fired += 1
\t_sync_hud()

func record_trophy(species_label: String, distance_m: int, is_vital: bool, points: int, species_id: String = "") -> void:
\tscore += points
\ttrophies.push_front({
\t\t"species": species_label,
\t\t"distance_m": maxi(0, distance_m),
\t\t"vital": is_vital,
\t\t"points": maxi(0, points),
\t\t"biome": biome,
\t\t"physics": physics_mode
\t})
\tif mode in ["freeroam", "contracts"] and species_id != "" and species_id != "target":
\t\t_spawn_agent(species_id, randf_range(34.0, 56.0))
\t_save_trophies()
\t_sync_hud()

func _sync_hud() -> void:
\tif wrist_hud and wrist_hud.has_method("update_readout"):
\t\twrist_hud.update_readout(biome, mode, physics_mode, score, wind_vector.length(), int(time_remaining), wave_number, player_health)

func _load_trophies() -> void:
\tif not FileAccess.file_exists(SAVE_PATH):
\t\treturn
\tvar f := FileAccess.open(SAVE_PATH, FileAccess.READ)
\tif f == null:
\t\treturn
\tvar parsed = JSON.parse_string(f.get_as_text())
\tif parsed is Array:
\t\tvar clean: Array = []
\t\tfor item in parsed:
\t\t\tif item is Dictionary and item.has("species") and item.has("points"):
\t\t\t\tclean.append(item)
\t\ttrophies = clean.slice(0, 40)

func _save_trophies() -> void:
\tvar f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
\tif f != null:
\t\tf.store_string(JSON.stringify(trophies.slice(0, 40)))
`,
    },
    {
      path: 'scripts/WristHUD.gd',
      category: 'Core VR Scripts',
      language: 'gdscript',
      summary: 'Diegetic 3D wrist plate mounted on the bow-hand controller displaying live Quest telemetry.',
      content: `extends Node3D
## Compact diegetic 3D wrist telemetry display mounted to the Meta Quest bow hand.

var label_3d: Label3D

func _ready() -> void:
\tvar backing := MeshInstance3D.new()
\tvar plate := BoxMesh.new()
\tplate.size = Vector3(0.11, 0.068, 0.008)
\tbacking.mesh = plate
\tvar mat := StandardMaterial3D.new()
\tmat.albedo_color = Color("#121816")
\tmat.roughness = 0.85
\tbacking.material_override = mat
\tadd_child(backing)

\tlabel_3d = Label3D.new()
\tlabel_3d.position = Vector3(0, 0, 0.006)
\tlabel_3d.pixel_size = 0.00052
\tlabel_3d.font_size = 24
\tlabel_3d.modulate = Color("#F4EFE6")
\tlabel_3d.text = "TIMBERLINE VR"
\tadd_child(label_3d)

func update_readout(biome: String, mode: String, physics: String, score: int, wind_mps: float, timer_s: int, wave_num: int = 1, hp: int = 100) -> void:
\tif not label_3d:
\t\treturn
\tvar line1 := "%s · %s" % [biome.to_upper(), mode.to_upper()]
\tvar line2 := "SCORE %d · %s" % [score, physics.to_upper()]
\tvar line3 := "WIND %.1f m/s" % wind_mps
\tif mode == "contracts":
\t\tline3 += " · %ds" % timer_s
\telif mode == "waves":
\t\tline3 = "WAVE %d · HP %d" % [wave_num, hp]
\tlabel_3d.text = "%s\\n%s\\n%s" % [line1, line2, line3]
`,
    },
    {
      path: 'README_QUEST_BUILD.md',
      category: 'Build Guide',
      language: 'markdown',
      summary: 'Step-by-step instructions to compile the native Android ARM64 APK and sideload it onto Meta Quest 2/3/Pro.',
      content: `# Timberline VR — Native Meta Quest APK Build Guide

This archive is a standalone **Godot 4.3+ OpenXR native Android VR project** targeting **Meta Quest 2, Quest 3, and Quest Pro** (ARM64 APK — zero WebXR or browser dependency).

## 1. Prerequisites
1. Install **Godot Engine 4.3+** (Standard edition) from godotengine.org.
2. In Godot, install **Android Build Templates** (\`Project -> Install Android Build Template...\`).
3. Install **OpenJDK 17** and **Android SDK (API 32 + NDK)** and set their paths in \`Editor -> Editor Settings -> Export -> Android\`.
4. Install the official **Godot OpenXR Vendors Plugin** from Godot's AssetLib (enables native Meta Quest OpenXR loader).

## 2. Export Native Meta Quest APK
1. Extract this ZIP archive and open \`project.godot\` in Godot 4.3+.
2. Go to \`Project -> Export...\` and select **Meta Quest (Android ARM64 APK)**.
3. Verify **XR Mode = OpenXR** and **Enable Meta Plugin = On**.
4. Click **Export Project...** to compile \`build/TimberlineVR-Quest.apk\`.

## 3. Sideload to Meta Quest Headset
Enable **Developer Mode** on your Meta Quest, connect via USB-C, and install via **Meta Quest Developer Hub** or terminal:

\`\`\`bash
adb install -r build/TimberlineVR-Quest.apk
\`\`\`

Launch **Timberline VR** from your headset's **App Library -> Unknown Sources**.

## Included Modules
- \`openxr_action_map.tres\` — Bound \`/interaction_profiles/oculus/touch_controller\` + Khronos fallback
- \`scenes/Main.tscn\` — XROrigin3D, Left/Right Touch controllers, BowRig, WristHUD, AudioRig, BiomeWorld
- \`scripts/BowRig.gd\` & \`scripts/ArrowBallistics.gd\` — Two-hand draw, Quest haptics, Realistic & Arcade trajectories
- \`scripts/WildlifeAgent.gd\` & \`scripts/RangeTarget.gd\` — Shootable low-poly herds, predators, and range bullseyes
- \`scripts/ProceduralAudio.gd\` — Zero-asset procedural archery audio synthesis

## Quest Touch Controls
- **Left Hand**: Holds the flexing low-poly recurve bow & Wrist Telemetry Plate
- **Right Trigger / Grip** (near bowstring): Grab arrow nock & pull back to draw with progressive haptics
- **Left Thumbstick**: Smooth terrain-clamped locomotion
- **Right Thumbstick**: ${snapDeg}° comfort snap-turn
- **Right B Button**: Toggle Realistic Ballistics vs. Arcade Fast-Draw + Aim Arc
- **Right A Button**: Cycle Game Modes (Free-Roam, Contracts, Predator Waves, Archery Range)
- **Left Y Button**: Switch Biome (Golden Autumn Pine Forest / Misty Alpine Winter Ridge)
`,
    },
  ];
}

/**
 * Verifies internal integrity of the generated Godot 4.3+ Meta Quest OpenXR bundle:
 * - Every res:// path referenced in scenes/scripts exists in the ZIP archive
 * - OpenXR Oculus Touch controller interaction profile is explicitly bound
 * - AndroidManifest declares ARM64 VR intent category and headtracking
 */
export function validateNativeQuestProjectBundle(files: NativeProjectFile[]): BundleValidationReport {
  const pathSet = new Set(files.map((f) => f.path));

  // 1. Check all res:// references resolve to files in the archive
  const missingRefs: string[] = [];
  const resRegex = /res:\/\/([A-Za-z0-9_./-]+)/g;
  for (const file of files) {
    let match: RegExpExecArray | null = resRegex.exec(file.content);
    while (match !== null) {
      const refPath = match[1];
      if (!pathSet.has(refPath)) {
        missingRefs.push(`${file.path} -> ${refPath}`);
      }
      match = resRegex.exec(file.content);
    }
  }

  // 2. Check OpenXR Touch interaction profile binding
  const actionMap = files.find((f) => f.path === 'openxr_action_map.tres')?.content ?? '';
  const hasTouchProfile =
    actionMap.includes('/interaction_profiles/oculus/touch_controller') &&
    actionMap.includes('interaction_profiles = [');

  // 3. Check AndroidManifest VR intent & headtracking
  const manifest = files.find((f) => f.path === 'android/build/AndroidManifest.xml')?.content ?? '';
  const hasQuestManifest =
    manifest.includes('com.oculus.intent.category.VR') &&
    manifest.includes('android.hardware.vr.headtracking');

  // 4. Check Main.tscn load_steps matches ext_resource count + 1
  const mainTscn = files.find((f) => f.path === 'scenes/Main.tscn')?.content ?? '';
  const loadStepsMatch = mainTscn.match(/load_steps=(\d+)/);
  const extCount = (mainTscn.match(/\[ext_resource /g) ?? []).length;
  const loadStepsOk = Boolean(loadStepsMatch && Number(loadStepsMatch[1]) === extCount + 1);

  const checks: BundleValidationCheck[] = [
    {
      id: 'res_refs',
      label: 'Scene & Script References',
      passed: missingRefs.length === 0,
      detail:
        missingRefs.length === 0
          ? 'All res:// script and resource references resolve cleanly'
          : `Missing: ${missingRefs.join(', ')}`,
    },
    {
      id: 'touch_profile',
      label: 'OpenXR Touch Profile',
      passed: hasTouchProfile,
      detail: hasTouchProfile
        ? 'Oculus Touch triggers, grips, thumbsticks, A/B/X/Y, aim pose & haptics bound'
        : 'Missing Oculus Touch interaction_profiles binding',
    },
    {
      id: 'manifest',
      label: 'Quest ARM64 Manifest',
      passed: hasQuestManifest,
      detail: hasQuestManifest
        ? 'VR launcher category & 6DoF headtracking declared'
        : 'Missing Quest VR AndroidManifest flags',
    },
    {
      id: 'tscn_header',
      label: 'Godot Scene Header',
      passed: loadStepsOk,
      detail: loadStepsOk
        ? `Main.tscn load_steps=${extCount + 1} verified`
        : 'Main.tscn load_steps mismatch',
    },
  ];

  return {
    valid: checks.every((c) => c.passed),
    fileCount: files.length,
    checks,
  };
}

export async function downloadNativeQuestProjectZip(config: GameConfig): Promise<void> {
  const safe = sanitizeConfig(config);
  const files = buildNativeQuestProjectFiles(safe);
  const report = validateNativeQuestProjectBundle(files);
  if (!report.valid) {
    throw new Error('Quest bundle integrity verification failed prior to archive packaging.');
  }

  const zip = new JSZip();
  const rootFolder = zip.folder('TimberlineVR-MetaQuest');
  if (!rootFolder) {
    throw new Error('Unable to initialize ZIP root directory.');
  }

  for (const file of files) {
    rootFolder.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TimberlineVR-MetaQuest-${safe.biome}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
