extends Node

signal contact(index, uv, pressed)
var config
var fingers := {}
var idle := 0.0
var previous_cap
var thermal := false
var battery_percent := -1
var charging := false
var safe_override := Rect2()

func _ready():
	config = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/handheld.json"))
	previous_cap = Engine.max_fps
	get_viewport().size_changed.connect(cancel)

func bounds():
	if safe_override.has_area():
		return safe_override
	if OS.get_name() in ["Android","iOS"]:
		return get_viewport().get_screen_transform().affine_inverse()*Rect2(DisplayServer.get_display_safe_area())
	return get_viewport().get_visible_rect()

func _input(event):
	if not (event is InputEventScreenTouch or event is InputEventScreenDrag):
		return
	var area = bounds()
	var id = event.index
	if (event is InputEventScreenTouch and (event.canceled or not event.pressed)) or not area.has_point(event.position):
		release(id)
		return
	if event is InputEventScreenDrag and not fingers.has(id):
		return
	idle = 0
	fingers[id] = (event.position-area.position)/area.size
	contact.emit(id,fingers[id],true)

func release(id):
	if fingers.has(id):
		var uv = fingers[id]
		fingers.erase(id)
		contact.emit(id,uv,false)

func cancel():
	for id in fingers.keys():
		release(id)

func limit(percent,is_charging):
	var low = percent>=0 and percent<=config.battery and not is_charging
	return int(config.eco if low or thermal or idle>=config.idle else config.fps)

func _process(dt):
	idle = idle+dt if fingers.is_empty() else 0
	Engine.max_fps = limit(battery_percent,charging)

func _notification(what):
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		cancel()

func _exit_tree():
	cancel()
	Engine.max_fps = previous_cap
