extends SceneTree

var capture = AudioEffectCapture.new()
func _initialize():
	call_deferred("run")

func sample():
	var deadline = Time.get_ticks_msec()+3000
	capture.clear_buffer()
	while capture.get_frames_available()<8192 and Time.get_ticks_msec()<deadline:
		await process_frame
	capture.clear_buffer()
	while capture.get_frames_available()<4096 and Time.get_ticks_msec()<deadline:
		await process_frame
	var frames = capture.get_buffer(4096)
	assert(frames.size()==4096)
	var energy = Vector2.ZERO
	for f in frames:
		energy += f*f
	return energy/frames.size()

func run():
	var count = AudioServer.bus_count
	var s = load("res://soundscape.gd").new()
	root.add_child(s)
	var ear = AudioListener2D.new()
	root.add_child(ear)
	ear.make_current()
	capture.buffer_length = .5
	AudioServer.add_bus_effect(0,capture)
	var noise = AudioStreamWAV.new()
	noise.format = AudioStreamWAV.FORMAT_8_BITS
	var data = PackedByteArray()
	seed(72)
	for i in 22050:
		data.append(randi_range(0,90))
	noise.data = data
	noise.loop_end = data.size()
	noise.loop_mode = AudioStreamWAV.LOOP_FORWARD
	assert(s.trigger("a","wind")==null)
	s.clips = {"gust":noise,"motor":noise}
	var p = s.trigger("a","engine",Vector2(-210,0))
	var left = await sample()
	p.position.x = 210
	var right = await sample()
	ear.position.x = 420
	var moved = await sample()
	assert(s.mix("Effects",-23))
	var low = await sample()
	assert(s.trigger("a","unknown")==null and p.playing)
	s.trigger("a","wind")
	var wind = await sample()
	s.stop("a")
	var silent = await sample()
	print("energy ",left,right,moved,low,wind,silent)
	assert(left.x>left.y and right.y>right.x and moved.x>moved.y)
	assert(low.x<moved.x*.02 and low.x>0 and wind.x>low.x and silent.length()<.000001)
	s.free()
	assert(count==AudioServer.bus_count)
	AudioServer.remove_bus_effect(0,0)
	print("PASS captured mix")
	quit()
