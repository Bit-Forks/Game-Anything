extends Node

signal performance(actor, pose, mouth_frame)
signal finished(skipped)
var shots
var camera
var actors
var caption
var control
var voices
var player = AudioStreamPlayer.new()
var active := false
var suspended := false
var index := 0
var elapsed := 0.0
var saved := {}
var voiced := -1
var mouths := {}
var poses := {}
var original_scales := {}

func bind_face(key, mouth: Node2D, animations: AnimationPlayer = null):
	if active or not is_instance_valid(mouth):
		return false
	mouths[key] = mouth
	if animations:
		poses[key] = animations
	return true

func perform(key, pose, frame):
	var mouth = mouths.get(key)
	if is_instance_valid(mouth):
		mouth.scale = original_scales[key]*Vector2(1,1+frame*.5)
	var track = poses.get(key)
	if is_instance_valid(track):
		if pose=="":
			track.stop()
		elif track.has_animation(pose) and track.current_animation != pose:
			track.play(pose)
	performance.emit(key,pose,frame)

func _ready():
	add_child(player)
	shots = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/director.json"))

func play(cam, cast, label, input_owner, audio = {}):
	if active or not is_inside_tree() or not cam is Node2D or not label is Label or not input_owner is Node:
		return false
	if input_owner==self or input_owner.is_ancestor_of(self):
		return false
	for actor in cast.values():
		if not is_instance_valid(actor) or not actor is Node2D:
			return false
	for key in mouths:
		if is_instance_valid(mouths[key]):
			original_scales[key] = mouths[key].scale
	if not audio.values().all(func(clip): return clip is AudioStream):
		return false
	for shot in shots:
		if not is_instance_valid(cast.get(shot.speaker)):
			return false
	camera = cam
	actors = cast.duplicate()
	caption = label
	control = input_owner
	voices = audio
	saved = {"camera":camera.position,"control":control.process_mode,"caption":caption.text}
	for actor in actors.values():
		saved[actor] = actor.position
	control.process_mode = Node.PROCESS_MODE_DISABLED
	active = true
	suspended = false
	index = 0
	elapsed = 0
	voiced = -1
	_process(0)
	return true

func interrupt(value = true):
	if active:
		suspended = value
		player.stream_paused = value

func sample_pair(pair, t):
	return Vector2(pair[0][0],pair[0][1]).lerp(Vector2(pair[1][0],pair[1][1]),t)

func _process(delta):
	if not active or suspended:
		return
	if not is_instance_valid(camera) or not is_instance_valid(caption):
		stop()
		return
	elapsed += delta
	while elapsed >= shots[index].duration:
		elapsed -= shots[index].duration
		var end = shots[index]
		if is_instance_valid(actors[end.speaker]):
			actors[end.speaker].position = sample_pair(end.motion,1)
			perform(end.speaker,end.pose,0)
			if not active:
				return
		index += 1
		if index >= shots.size():
			stop(false)
			return
	var s = shots[index]
	if not is_instance_valid(actors[s.speaker]):
		stop()
		return
	var t = elapsed/s.duration
	camera.position = sample_pair(s.camera,t)
	actors[s.speaker].position = sample_pair(s.motion,t)
	caption.text = s.line
	if voiced != index:
		player.stop()
		voiced = index
		player.stream = voices.get(s.voice)
		if player.stream and elapsed < player.stream.get_length():
			player.play(elapsed)
	var mouth = 0
	for lip in s.lips:
		if lip.at > elapsed:
			break
		mouth = int(lip.frame)
	perform(s.speaker,s.pose,mouth)

func stop(skipped = true):
	if not active:
		return
	active = false
	player.stream_paused = false
	player.stop()
	if is_instance_valid(control):
		control.process_mode = saved.control
	if is_instance_valid(camera):
		camera.position = saved.camera
	if is_instance_valid(caption):
		caption.text = saved.caption
	for key in actors:
		var actor = actors[key]
		if is_instance_valid(actor):
			actor.position = saved[actor]
			perform(key,"",0)
	finished.emit(skipped)

func _exit_tree():
	stop()
