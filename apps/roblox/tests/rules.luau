local Rules = require("../src/shared/Rules")
local Map = require("../src/shared/MapData")

local function verify(name, test)
	test()
	print("OK: " .. name)
end

verify("a praça tem spawn válido e caminho até a árvore", function()
	assert(Rules.canStand(Map, Map.spawn.x, Map.spawn.y))
	local queue = {{Map.spawn.x, Map.spawn.y}}
	local visited = {}
	local index = 1
	while index <= #queue do
		local x, y = table.unpack(queue[index])
		index += 1
		local key = `{x}:{y}`
		if visited[key] or not Rules.canStand(Map, x, y) then continue end
		visited[key] = true
		if Rules.inReach(Map, x, y) then return end
		for _, delta in {{8,0},{-8,0},{0,8},{0,-8}} do table.insert(queue, {x + delta[1], y + delta[2]}) end
	end
	error("Árvore inacessível")
end)

verify("movimento atravessa a praça e para nas paredes e bordas", function()
	local x, y = Rules.move(Map, Map.spawn.x, Map.spawn.y, 1, 0)
	assert(x == Map.spawn.x + 8 and y == Map.spawn.y)
	local dx, dy = Rules.move(Map, Map.spawn.x, Map.spawn.y, 1, 1)
	assert(math.abs((dx - Map.spawn.x)^2 + (dy - Map.spawn.y)^2 - 64) < 0.001)
	assert(not Rules.canStand(Map, -1, y))
	assert(not Rules.canStand(Map, Map.tree.x, Map.tree.y))
	for row, line in Map.blocked do
		local col = string.find(line, "1", 1, true)
		if col then
			assert(not Rules.canStand(Map, (col - 0.5) * Map.tile, (row - 0.5) * Map.tile))
		end
	end
	local nearEdge, edgeY = 10, 16
	local edgeMap = {width=32,height=32,tile=32,blocked={"0"},tree={x=500,y=500}}
	local stopped = Rules.move(edgeMap, nearEdge, edgeY, -1, 0)
	assert(stopped == nearEdge)
end)

verify("servidor rejeita teleporte, valores inválidos e sequências repetidas", function()
	local player = Rules.newPlayer(Map)
	assert(not Rules.enqueue(player, 1, 1000, 0))
	assert(not Rules.enqueue(player, 1, 0/0, 0))
	assert(not Rules.enqueue(player, 1, "1", 0))
	assert(Rules.enqueue(player, 1, 1, 0))
	assert(not Rules.enqueue(player, 1, 1, 0))
	Rules.advance(player, Map, 1)
	assert(player.ack == 1 and player.facing == "right" and player.x == Map.spawn.x + 8)
	for seq = 2, 5 do assert(Rules.enqueue(player, seq, 0, 0)) end
	assert(not Rules.enqueue(player, 6, 0, 0))
end)

verify("coleta valida alcance e ferramenta e recompensa somente um jogador", function()
	local first, second = Rules.newPlayer(Map), Rules.newPlayer(Map)
	local tree = { readyAt = 0 }
	assert(not Rules.gather(first, Map, tree, 1))
	first.x, first.y = Map.tree.x - 32, Map.tree.y
	second.x, second.y = first.x, first.y
	assert(Rules.canStand(Map, first.x, first.y))
	first.hasAxe = false
	assert(not Rules.gather(first, Map, tree, 1))
	assert(tree.readyAt == 0 and first.wood == 0)
	first.hasAxe = true
	assert(Rules.gather(first, Map, tree, 1))
	assert(not Rules.gather(second, Map, tree, 1))
	assert(first.wood == 3 and first.xp == 10 and second.wood == 0)
	assert(Rules.gather(second, Map, tree, 1 + Rules.treeCooldown))
	assert(second.wood == 3 and second.xp == 10)
end)

verify("aparência aceita somente índices válidos das opções", function()
	assert(Rules.look(6, 5, 3, 4).style == 4)
	assert(not Rules.look(7, 1, 1, 1))
	assert(not Rules.look(1, 1, 0/0, 1))
	assert(not Rules.look(1, 1, 1, "curto"))
end)
