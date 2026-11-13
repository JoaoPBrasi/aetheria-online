local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

Players.CharacterAutoLoads = false
local shared = ReplicatedStorage:WaitForChild("Aetheria")
local Rules = require(shared.Rules)
local Map = require(shared.MapData)

local remotes = Instance.new("Folder")
remotes.Name = "Rede"
local function remote(name)
	local event = Instance.new("RemoteEvent")
	event.Name = name
	event.Parent = remotes
	return event
end
local move = remote("Mover")
local snapshot = remote("Mundo")
local gather = remote("Coletar")
local changeLook = remote("Aparencia")
local feedback = remote("Retorno")

local players = {}
local tree = { readyAt = 0 }

local function join(player)
	if players[player] then return end
	players[player] = Rules.newPlayer(Map)
	player:SetAttribute("Madeira", 0)
	player:SetAttribute("LenhadorXP", 0)
end
Players.PlayerAdded:Connect(join)
Players.PlayerRemoving:Connect(function(player) players[player] = nil end)
for _, player in Players:GetPlayers() do join(player) end

move.OnServerEvent:Connect(function(player, sequence, dx, dy)
	local state = players[player]
	local now = workspace:GetServerTimeNow()
	if not state then return end
	if now - (state.moveWindow or 0) >= 1 then
		state.moveWindow, state.moveRequests = now, 0
	end
	if state.moveRequests >= 45 then return end
	state.moveRequests += 1
	Rules.enqueue(state, sequence, dx, dy)
end)

gather.OnServerEvent:Connect(function(player)
	local state = players[player]
	local now = workspace:GetServerTimeNow()
	if not state or now - (state.lastGatherRequest or 0) < 0.2 then return end
	state.lastGatherRequest = now
	local success, message = Rules.gather(state, Map, tree, now)
	if success then
		player:SetAttribute("Madeira", state.wood)
		player:SetAttribute("LenhadorXP", state.xp)
	end
	feedback:FireClient(player, success, message)
end)

changeLook.OnServerEvent:Connect(function(player, clothes, skin, hair, style)
	local state = players[player]
	local now = workspace:GetServerTimeNow()
	if not state or now - (state.lastLookRequest or 0) < 0.2 then return end
	state.lastLookRequest = now
	local look = Rules.look(clothes, skin, hair, style)
	if look then state.look = look end
end)

local accumulated, ticks = 0, 0
RunService.Heartbeat:Connect(function(dt)
	accumulated += math.min(dt, Rules.step * 4)
	while accumulated >= Rules.step do
		accumulated -= Rules.step
		local now = workspace:GetServerTimeNow()
		for _, state in players do Rules.advance(state, Map, now) end
		ticks += 1
		if ticks % 2 == 0 then
			local list = {}
			for player, state in players do
				table.insert(list, {
					id = player.UserId, name = player.DisplayName,
					x = state.x, y = state.y, ack = state.ack, facing = state.facing,
					walking = now - state.lastWalk < 0.12, look = state.look,
				})
			end
			snapshot:FireAllClients(now, list, tree.readyAt)
		end
	end
end)

remotes.Parent = shared
