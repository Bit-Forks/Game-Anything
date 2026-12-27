extends SceneTree
func _initialize():
	call_deferred("run")
func run():
	var h = load("res://handheld.gd").new()
	var cap = Engine.max_fps
	root.add_child(h)
	h.safe_override = Rect2(20,30,400,200)
	for id in [1,3,6]:
		var e = InputEventScreenTouch.new()
		e.index = id
		e.position = Vector2(220,130) if id!=6 else Vector2.ZERO
		e.pressed = true
		root.push_input(e,true)
	assert(h.fingers.size()==2 and h.fingers[3]==Vector2(.5,.5))
	assert(h.limit(-1,false)==60 and h.limit(20,false)==30 and h.limit(10,true)==60)
	h.cancel()
	h._process(16)
	assert(h.fingers.is_empty() and Engine.max_fps==30)
	h.free()
	assert(Engine.max_fps==cap)
	print("PASS multitouch safe bounds, low power, idle and restore")
	quit()
