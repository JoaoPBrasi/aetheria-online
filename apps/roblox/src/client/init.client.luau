local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local player = Players.LocalPlayer
local shared = ReplicatedStorage:WaitForChild("Aetheria")
local Rules = require(shared:WaitForChild("Rules"))
local Map = require(shared:WaitForChild("MapData"))
local Art = require(shared:WaitForChild("ArtData"))
local View = require(script:WaitForChild("View"))
local network = shared:WaitForChild("Rede")
local move = network:WaitForChild("Mover")
local snapshot = network:WaitForChild("Mundo")
local gather = network:WaitForChild("Coletar")
local appearance = network:WaitForChild("Aparencia")
local feedback = network:WaitForChild("Retorno")

local cream = Color3.fromRGB(245, 232, 192)
local forest = Color3.fromRGB(24, 47, 37)
local gold = Color3.fromRGB(218, 186, 112)
local gui = Instance.new("ScreenGui")
gui.Name = "Brumavale"
gui.ResetOnSpawn = false
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = player:WaitForChild("PlayerGui")

local function create(class, parent, properties)
	local instance = Instance.new(class)
	for key, value in properties do instance[key] = value end
	instance.Parent = parent
	return instance
end

local function panel(parent, size, position)
	local frame = create("Frame", parent, {Size = size, Position = position, BackgroundColor3 = forest, BorderSizePixel = 0})
	create("UICorner", frame, {CornerRadius = UDim.new(0, 8)})
	create("UIStroke", frame, {Color = gold, Transparency = 0.45})
	return frame
end

local function label(parent, text, size, position, fontSize)
	return create("TextLabel", parent, {
		Text = text, Size = size, Position = position, TextColor3 = cream, TextSize = fontSize,
		BackgroundTransparency = 1, Font = Enum.Font.GothamMedium,
	})
end

local function button(parent, text, size, position, action)
	local item = create("TextButton", parent, {
		Text = text, Size = size, Position = position, BackgroundColor3 = forest,
		TextColor3 = cream, TextSize = 14, BorderSizePixel = 0, Font = Enum.Font.GothamBold,
	})
	create("UICorner", item, {CornerRadius = UDim.new(0, 6)})
	create("UIStroke", item, {Color = gold, Transparency = 0.4})
	if action then item.Activated:Connect(action) end
	return item
end

local viewport = create("Frame", gui, {
	Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(23, 45, 30), ClipsDescendants = true,
})
local world = create("Frame", viewport, {Size = UDim2.fromOffset(Map.width, Map.height), BackgroundTransparency = 1})
local scale = create("UIScale", world, {Scale = 1})
local loading = label(gui, "Carregando Brumavale…", UDim2.fromScale(1, 0.2), UDim2.fromScale(0, 0.4), 16)
loading.ZIndex = 10
local loaded, view = pcall(View.new, world, Map, Art, shared:WaitForChild("Pixels"), Rules)
if not loaded then
	loading.Text = "Falha ao carregar a arte. Confira a janela Output do Studio."
	loading.TextWrapped = true
	warn("Brumavale: " .. tostring(view))
	return
end
loading:Destroy()

local header = panel(gui, UDim2.fromOffset(218, 67), UDim2.fromOffset(14, 14))
header.ZIndex = 3
local title = label(header, "BRUMAVALE", UDim2.fromOffset(218, 28), UDim2.fromOffset(0, 5), 16)
title.TextColor3 = gold
local inventory = label(header, "Machado  ·  Madeira 0  ·  XP 0", UDim2.fromOffset(218, 26), UDim2.fromOffset(0, 33), 12)
local function updateInventory()
	inventory.Text = `Machado  ·  Madeira {player:GetAttribute("Madeira") or 0}  ·  XP {player:GetAttribute("LenhadorXP") or 0}`
end
player:GetAttributeChangedSignal("Madeira"):Connect(updateInventory)
player:GetAttributeChangedSignal("LenhadorXP"):Connect(updateInventory)
updateInventory()

local toast = label(gui, "", UDim2.new(1, -32, 0, 36), UDim2.fromOffset(16, 84), 14)
toast.ZIndex = 4
toast.TextStrokeTransparency = 0.35
toast.TextWrapped = true
local hint = label(gui, if UserInputService.TouchEnabled then "Aproxime-se da árvore para coletar" else "WASD / setas para mover  ·  E para coletar", UDim2.new(1, -24, 0, 24), UDim2.new(0, 12, 1, -33), 12)
hint.ZIndex = 3
hint.TextStrokeTransparency = 0.35

local look = Rules.look(1, 2, 1, 1)
local draft
local editor = panel(gui, UDim2.fromOffset(292, 350), UDim2.fromScale(0.5, 0.5))
editor.AnchorPoint = Vector2.new(0.5, 0.5)
editor.ZIndex = 6
editor.Visible = false
local editorScale = create("UIScale", editor, {Scale = 1})
local headerScale = create("UIScale", header, {Scale = 1})
local function fitPanels()
	local size = viewport.AbsoluteSize
	editorScale.Scale = math.clamp(math.min((size.X - 24) / 292, (size.Y - 24) / 350), 0.5, 1)
	headerScale.Scale = if size.X < 348 then 0.84 else 1
end
viewport:GetPropertyChangedSignal("AbsoluteSize"):Connect(fitPanels)
fitPanels()
label(editor, "Personalizar personagem", UDim2.fromOffset(292, 36), UDim2.fromOffset(0, 10), 16)
local preview = view:avatar(editor)
preview.holder.Position = UDim2.fromOffset(146, 133)
preview.holder.ZIndex = 2
local options = {}
for index, item in {{"clothes", "Roupa"}, {"skin", "Pele"}, {"hair", "Cor do cabelo"}, {"style", "Cabelo"}} do
	local key, name = item[1], item[2]
	local y = 139 + (index - 1) * 41
	label(editor, name, UDim2.fromOffset(111, 34), UDim2.fromOffset(12, y), 12)
	options[key] = button(editor, "", UDim2.fromOffset(145, 34), UDim2.fromOffset(129, y), function()
		local count = if key == "style" then #Rules.hair else #Rules.palettes[key]
		draft[key] = draft[key] % count + 1
	end)
end
button(editor, "Voltar", UDim2.fromOffset(100, 33), UDim2.fromOffset(18, 307), function() editor.Visible = false end)
button(editor, "Aplicar", UDim2.fromOffset(137, 33), UDim2.fromOffset(137, 307), function()
	appearance:FireServer(draft.clothes, draft.skin, draft.hair, draft.style)
	editor.Visible = false
end)
local open = button(gui, "Aparência", UDim2.fromOffset(95, 37), UDim2.new(1, -109, 0, 14), function()
	draft = table.clone(look)
	editor.Visible = true
end)
open.ZIndex = 3

local keyboard = {
	[Enum.KeyCode.W] = "up", [Enum.KeyCode.Up] = "up", [Enum.KeyCode.S] = "down", [Enum.KeyCode.Down] = "down",
	[Enum.KeyCode.A] = "left", [Enum.KeyCode.Left] = "left", [Enum.KeyCode.D] = "right", [Enum.KeyCode.Right] = "right",
}
local held, touch = {}, {}
local function requestGather()
	if not editor.Visible then gather:FireServer() end
end
UserInputService.InputBegan:Connect(function(input, processed)
	if processed or editor.Visible then return end
	if keyboard[input.KeyCode] then held[input.KeyCode] = true end
	if input.KeyCode == Enum.KeyCode.E then requestGather() end
end)
UserInputService.InputEnded:Connect(function(input)
	held[input.KeyCode] = nil
	touch[input] = nil
end)
UserInputService.WindowFocusReleased:Connect(function() table.clear(held); table.clear(touch) end)
if UserInputService.TouchEnabled then
	for _, direction in {{"up", "↑", 58, -136}, {"down", "↓", 58, -89}, {"left", "←", 10, -89}, {"right", "→", 106, -89}} do
		local control = button(gui, direction[2], UDim2.fromOffset(44, 44), UDim2.new(0, direction[3], 1, direction[4]))
		control.ZIndex = 3
		control.InputBegan:Connect(function(input)
			if input.UserInputType == Enum.UserInputType.Touch then touch[input] = direction[1] end
		end)
	end
end
local collect = button(gui, "Coletar", UDim2.fromOffset(122, 44), UDim2.new(1, -136, 1, -89), requestGather)
collect.ZIndex = 3
collect.Visible = false

local localAvatar = view:avatar(world)
local remotes = {}
local pending = {}
local sequence, accumulated = 0, 0
local x, y = Map.spawn.x, Map.spawn.y
local visualX, visualY = x, y
local facing, lastMove, gestureUntil = "down", -math.huge, 0
local toastUntil, readyAt = 0, 0

feedback.OnClientEvent:Connect(function(success, message)
	local now = workspace:GetServerTimeNow()
	toast.Text = message
	toast.TextColor3 = if success then gold else cream
	toastUntil = now + 2.5
	if success then gestureUntil = now + 8 / 12 end
end)

snapshot.OnClientEvent:Connect(function(at, list, treeReadyAt)
	readyAt = treeReadyAt
	local seen = {}
	for _, state in list do
		if state.id == player.UserId then
			look, facing = state.look, state.facing
			while pending[1] and pending[1].seq <= state.ack do table.remove(pending, 1) end
			x, y = state.x, state.y
			for _, input in pending do
				x, y = Rules.move(Map, x, y, input.dx, input.dy)
				facing = Rules.facing(input.dx, input.dy, facing)
			end
		else
			seen[state.id] = true
			local remote = remotes[state.id]
			if not remote then
				remote = { avatar = view:avatar(world, state.name), samples = {} }
				remotes[state.id] = remote
			end
			state.at = at
			table.insert(remote.samples, state)
			if #remote.samples > 5 then table.remove(remote.samples, 1) end
		end
	end
	for id, remote in remotes do
		if not seen[id] then remote.avatar.holder:Destroy(); remotes[id] = nil end
	end
end)

local function directions()
	if editor.Visible then return 0, 0 end
	local active = {}
	for key in held do active[keyboard[key]] = true end
	for _, direction in touch do active[direction] = true end
	return (active.right and 1 or 0) - (active.left and 1 or 0), (active.down and 1 or 0) - (active.up and 1 or 0)
end

local function remotePose(remote, target)
	local samples = remote.samples
	local older = samples[1]
	for index = 2, #samples do
		local newer = samples[index]
		if newer.at >= target then
			local ratio = math.clamp((target - older.at) / math.max(0.001, newer.at - older.at), 0, 1)
			return older.x + (newer.x - older.x) * ratio, older.y + (newer.y - older.y) * ratio, newer
		end
		older = newer
	end
	return older.x, older.y, older
end

local function follow(position, span, limit, zoom)
	if limit * zoom <= span then return (span - limit * zoom) / 2 end
	return math.clamp(span / 2 - position * zoom, span - limit * zoom, 0)
end

RunService.RenderStepped:Connect(function(dt)
	local now = workspace:GetServerTimeNow()
	while pending[1] and now - pending[1].at > 1 do table.remove(pending, 1) end
	accumulated = math.min(accumulated + dt, Rules.step * 2)
	if accumulated >= Rules.step then
		accumulated -= Rules.step
		local dx, dy = directions()
		if (dx ~= 0 or dy ~= 0) and #pending < 8 then
			sequence += 1
			table.insert(pending, {seq = sequence, dx = dx, dy = dy, at = now})
			move:FireServer(sequence, dx, dy)
			local nextX, nextY = Rules.move(Map, x, y, dx, dy)
			facing = Rules.facing(dx, dy, facing)
			if nextX ~= x or nextY ~= y then lastMove = now; gestureUntil = 0 end
			x, y = nextX, nextY
		end
	end
	local smoothing = 1 - math.exp(-dt * 25)
	visualX += (x - visualX) * smoothing
	visualY += (y - visualY) * smoothing
	local walking = now - lastMove < 0.12
	local gesture = now < gestureUntil
	local state = if gesture then "chop" elseif walking then "walk" else "idle"
	local frame = if gesture then math.clamp(math.floor((now - gestureUntil + 8 / 12) * 12), 0, 7) elseif walking then math.floor(now * 10) % 6 else math.floor(now * 5) % 4
	view:pose(localAvatar, look, facing, state, frame)
	view:move(localAvatar, visualX, visualY)
	for _, remote in remotes do
		local px, py, pose = remotePose(remote, now - 0.12)
		view:move(remote.avatar, px, py)
		view:pose(remote.avatar, pose.look, pose.facing, if pose.walking then "walk" else "idle", if pose.walking then math.floor(now * 10) % 6 else math.floor(now * 5) % 4)
	end
	local width, height = viewport.AbsoluteSize.X, viewport.AbsoluteSize.Y
	local zoom = math.clamp(math.min(width / 640, height / 510), 0.7, 1.5)
	scale.Scale = zoom
	world.Position = UDim2.fromOffset(math.round(follow(visualX, width, Map.width, zoom)), math.round(follow(visualY, height, Map.height, zoom)))
	view:environment(now, readyAt)
	toast.Visible = now < toastUntil
	collect.Visible = Rules.inReach(Map, x, y) and not editor.Visible
	collect.Text = if now < readyAt then `Crescendo {math.ceil(readyAt - now)}s` else "Coletar madeira"
	if editor.Visible then
		view:pose(preview, draft, "down", "idle", math.floor(now * 5) % 4)
		for key, option in options do
			if key == "style" then option.Text = Rules.hair[draft.style] .. "  ›"
			else option.BackgroundColor3 = Color3.fromHex(Rules.palettes[key][draft[key]]); option.Text = `Tom {draft[key]}  ›` end
		end
	end
end)
