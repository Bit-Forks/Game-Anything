extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var stage = load("res://atelier/stage_Harbor.tscn").instantiate()
	var actor = stage.get_node("Cast0")
	var face = actor.get_node("Mouth")
	var d = load("res://director/director.gd").new()
	var locale = load("res://languages/languages.gd").new()
	var mix = load("res://soundscape/soundscape.gd").new()
	var cam = Camera2D.new()
	var label = Label.new()
	var input = Node.new()
	for n in [stage,d,mix,cam,label,input]:
		root.add_child(n)
	assert(d.bind_face("Finch",face))
	d.player.bus = mix.buses.Effects
	var original = d.shots
	var wav = AudioStreamWAV.new()
	var bytes = PackedByteArray()
	bytes.resize(22050)
	wav.data = bytes
	for code in ["zh_CN","es","en"]:
		d.shots = locale.localize(original,code,{"name":"Sol"})
		assert(d.shots.size()==2)
		var voices = {}
		for shot in d.shots:
			voices[shot.voice] = wav
		assert(d.play(cam,{"Finch":actor},label,input,voices))
		await process_frame
		assert(d.player.playing and face.scale.y>1 and label.text.begins_with("Sol"))
		d.interrupt()
		assert(d.player.stream_paused)
		d.interrupt(false)
		while d.active:
			await process_frame
		assert(not d.player.playing and input.can_process() and face.scale.y==1 and actor.position==Vector2(80,121))
	original[0].duration = 2
	assert(locale.localize(original,"en",{"name":"Sol"}).is_empty())
	d.free()
	mix.free()
	await create_timer(.15).timeout
	print("PASS stage, mouth, localized dialogue and bus, 3 replay cycles")
	quit()
