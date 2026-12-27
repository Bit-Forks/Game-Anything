extends CanvasLayer

var config
var post := ColorRect.new()
var surface := ShaderMaterial.new()
var full
var overlay
var target
var light
var original
var energy

func material(file):
	var mat = ShaderMaterial.new()
	mat.shader = load(get_script().resource_path.get_base_dir()+"/"+file)
	return mat

func _ready():
	config = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/weather.json"))
	surface = material("wet.gdshader")
	var c = config.albedo
	surface.set_shader_parameter("base_color",Color(c[0],c[1],c[2]))
	full = material("storm.gdshader")
	overlay = material("drizzle.gdshader")
	post.material = full
	post.material.set_shader_parameter("exposure",config.exposure)
	post.mouse_filter = Control.MOUSE_FILTER_IGNORE
	post.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	layer = 0
	add_child(post)
	post.hide()

func attach(mesh, sun):
	restore()
	target = mesh
	light = sun
	original = mesh.material_override
	energy = sun.light_energy
	set_quality(2)

func set_quality(level):
	if level <= 0:
		restore()
		return
	target.material_override = surface
	light.light_energy = config.sun
	post.show()
	post.material = overlay if level == 1 else full
	set_rain(config.rain)

func set_rain(amount):
	for mat in [surface,post.material]:
		mat.set_shader_parameter("rain",clampf(amount,0,1))

func restore():
	post.hide()
	if is_instance_valid(target):
		target.material_override = original
	if is_instance_valid(light):
		light.light_energy = energy

func _exit_tree():
	restore()
