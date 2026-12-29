"""Lineups, legal random rosters, the snake draft and the three pickup windows."""

import numpy as np, numba as nb

QB, RB, WR, TE, K, DEF = range(6)
PC = {"QB": 0, "RB": 1, "WR": 2, "TE": 3, "K": 4, "DEF": 5}
# Depth weights for snake picks and waiver swaps.
DW = np.zeros((5, 12), np.float64)
DW[0, :3] = [0.85, 0.25, 0.03]
DW[1, :8] = [0.88, 0.77, 0.48, 0.24, 0.11, 0.07, 0.02, 0.01]
DW[2, :10] = [0.90, 0.86, 0.85, 0.58, 0.35, 0.22, 0.12, 0.07, 0.03, 0.01]
DW[3, :3] = [0.93, 0.12, 0.01]
DW[4, :3] = [0.85, 0.25, 0.03]
CLS = np.array([0, 1, 2, 2, 3, 4])  # QB RB REC REC K DEF


@nb.njit(cache=True)
def lineup(ro, n, w, proj, act, pos, out, th):
    """Best lineup by projection. Returns actual points; out[k]=player index per slot; th = per class (threshold projection, displaced points)."""
    b = out
    b[:] = -1
    bp = np.zeros(9)  # QB, RB1, RB2, R1, R2, R3, FLEX, K, DEF
    r = np.full(3, -1)
    rp = np.zeros(3)
    q = np.full(4, -1)
    qp = np.zeros(4)
    for i in range(n):
        p = ro[i]
        v = proj[p, w]
        if v <= 0:
            continue
        c = pos[p]
        if c == 0:
            if v > bp[0]:
                bp[0] = v
                b[0] = p
        elif c == 4:
            if v > bp[7]:
                bp[7] = v
                b[7] = p
        elif c == 5:
            if v > bp[8]:
                bp[8] = v
                b[8] = p
        elif c == 1:
            for j in range(3):
                if v > rp[j]:
                    for k in range(2, j, -1):
                        rp[k] = rp[k - 1]
                        r[k] = r[k - 1]
                    rp[j] = v
                    r[j] = p
                    break
        else:
            for j in range(4):
                if v > qp[j]:
                    for k in range(3, j, -1):
                        qp[k] = qp[k - 1]
                        q[k] = q[k - 1]
                    qp[j] = v
                    q[j] = p
                    break
    b[1] = r[0]
    bp[1] = rp[0]
    b[2] = r[1]
    bp[2] = rp[1]
    for j in range(3):
        b[3 + j] = q[j]
        bp[3 + j] = qp[j]
    if rp[2] >= qp[3]:
        b[6] = r[2]
        bp[6] = rp[2]
    else:
        b[6] = q[3]
        bp[6] = qp[3]
    t = 0.0
    for s in range(9):
        out[s] = b[s]
        if b[s] >= 0:
            t += act[b[s], w]
    a = lambda s: act[b[s], w] if b[s] >= 0 else 0.0
    th[0, 0] = bp[0]
    th[0, 1] = a(0)
    th[3, 0] = bp[7]
    th[3, 1] = a(7)
    th[4, 0] = bp[8]
    th[4, 1] = a(8)
    if bp[2] <= bp[6]:
        th[1, 0] = bp[2]
        th[1, 1] = a(2)
    else:
        th[1, 0] = bp[6]
        th[1, 1] = a(6)
    if bp[5] <= bp[6]:
        th[2, 0] = bp[5]
        th[2, 1] = a(5)
    else:
        th[2, 0] = bp[6]
        th[2, 1] = a(6)
    return t


@nb.njit(cache=True)
def assign(price, cls, keep, cap, nt, iters, seed, lock, maxkeep):
    """Random legal rosters: 14 spots, minimum positions, the cap. lock[i]>=0 fixes player i on that team."""
    np.random.seed(seed)
    n = len(price)
    own = np.full(n, -1)
    cnt = np.zeros((nt, 5), np.int64)
    tot = np.zeros(nt, np.int64)
    sp = np.zeros(nt)
    kp = np.zeros(nt, np.int64)
    mn = np.array([2, 4, 5, 1, 1])
    for i in range(n):
        if lock[i] >= 0:
            t = lock[i]
            own[i] = t
            cnt[t, cls[i]] += 1
            tot[t] += 1
            sp[t] += price[i]
            kp[t] += keep[i]
    order = np.random.permutation(n)
    for ps in range(2):
        for i in order:
            if own[i] >= 0:
                continue
            best = -1
            bs = 1e18
            for t in range(nt):
                if tot[t] >= 14:
                    continue
                need = 0
                for c in range(5):
                    need += max(0, mn[c] - cnt[t, c])
                if cnt[t, cls[i]] >= mn[cls[i]] and (ps == 0 or tot[t] + need >= 14):
                    continue
                s = sp[t] + np.random.random() * 40 + (100 if keep[i] and kp[t] >= maxkeep else 0)
                if s < bs:
                    bs = s
                    best = t
            if best >= 0:
                own[i] = best
                cnt[best, cls[i]] += 1
                tot[best] += 1
                sp[best] += price[i]
                kp[best] += keep[i]
    for i in order:  # anything left goes wherever there is room
        if own[i] < 0:
            for t in range(nt):
                if tot[t] < 14:
                    own[i] = t
                    cnt[t, cls[i]] += 1
                    tot[t] += 1
                    sp[t] += price[i]
                    kp[t] += keep[i]
                    break

    def en(s, k):
        return max(0.0, s - cap) ** 2 + 30.0 * max(0, k - maxkeep)

    E = 0.0
    for t in range(nt):
        E += en(sp[t], kp[t])
    for it in range(iters):
        i = np.random.randint(n)
        j = np.random.randint(n)
        a = own[i]
        b = own[j]
        if a == b or a < 0 or b < 0 or lock[i] >= 0 or lock[j] >= 0:
            continue
        ci = cls[i]
        cj = cls[j]
        if ci != cj and (cnt[a, ci] <= mn[ci] or cnt[b, cj] <= mn[cj]):
            continue
        if ci != cj and (ci in (0, 3, 4) or cj in (0, 3, 4)):
            continue
        d = price[j] - price[i]
        dk = keep[j] - keep[i]
        e = en(sp[a] + d, kp[a] + dk) + en(sp[b] - d, kp[b] - dk) - en(sp[a], kp[a]) - en(sp[b], kp[b])
        T = max(0.5, 60.0 * (1 - 2.0 * it / iters))
        if e <= 0 or np.random.random() < np.exp(-e / T):
            own[i] = b
            own[j] = a
            cnt[a, ci] -= 1
            cnt[a, cj] += 1
            cnt[b, cj] -= 1
            cnt[b, ci] += 1
            sp[a] += d
            sp[b] -= d
            kp[a] += dk
            kp[b] -= dk
            E += e
        if it > iters // 2 and E <= 0:
            break
    return own, sp, E


@nb.njit(cache=True)
def exchange(ro, n, vals, cls, weights, options, free, adding, locked):
    """Score one insert or one swap. Only the weakest unlocked player in each
    class can be the best drop. Reuse the sorted depth list across options.
    """
    depth = np.zeros((5, 26))
    sizes = np.zeros(5, np.int64)
    tail = np.full(5, -1)
    for i in range(n):
        p = ro[i]
        c, x = cls[p], vals[p]
        k = sizes[c]
        if not locked[p] and (tail[c] < 0 or x <= vals[ro[tail[c]]]):
            tail[c] = i
        while k > 0 and depth[c, k - 1] < x:
            depth[c, k] = depth[c, k - 1]
            k -= 1
        depth[c, k] = x
        sizes[c] += 1
    gain = -1.0 if adding else 0.12
    pick, drop = -1, -1
    for p in options:
        if p < 0 or not free[p] or locked[p]:
            continue
        c, x = cls[p], vals[p]
        k = min(sizes[c], 11)
        increase = x * weights[c, k] if sizes[c] < 12 else 0.0
        for j in range(k - 1, -1, -1):
            if depth[c, j] >= x:
                break
            increase += (x - depth[c, j]) * (weights[c, j] - weights[c, j + 1])
        if adding:
            if increase > gain:
                gain, pick = increase, p
            continue
        for g in range(5):
            if tail[g] < 0:
                continue
            # Weaker locked players move up a slot after the drop. In
            # a same-position swap the incoming player must rank higher.
            val = vals[ro[tail[g]]]
            if g == c and x <= val:
                continue
            end = sizes[g] - 1 + (g == c)
            loss = weights[g, end] * val if end < 12 else 0.0
            j = sizes[g] - 1
            while depth[g, j] < val:
                if end <= 12:
                    diff = weights[g, end - 1] - (weights[g, end] if end < 12 else 0.0)
                    loss += (val - depth[g, j]) * diff
                end -= 1
                j -= 1
            if increase - loss > gain:
                gain, pick, drop = increase - loss, p, tail[g]
    return pick, drop


@nb.njit(cache=True)
def options_by_position(order, pos, free, values, locked):
    quota = np.array([2, 4, 4, 2, 2, 2])
    out = np.full(16, -1)
    k = 0
    for p in order:
        if values[p] <= 0 or k == 16:
            break
        if free[p] and not locked[p] and quota[pos[p]] > 0:
            out[k] = p
            k += 1
            quota[pos[p]] -= 1
    return out


@nb.njit(cache=True)
def environment(owner, pos, cls, proj, act, rv, locked, seed):
    """Common benches and waiver offers. Also collect the displaced starter
    thresholds for the marginal-value study, weekly points, and how often the
    k-th most valuable player drafted at each position started for his team."""
    np.random.seed(seed)
    nw = proj.shape[1]
    ro = np.full((12, 23), -1)
    count = np.zeros(12, np.int64)
    free = owner == -1
    for p, t in enumerate(owner):
        if t >= 0:
            ro[t, count[t]] = p
            count[t] += 1
    slot = np.random.permutation(12)
    v = rv[:, 0] * np.exp(0.12 * np.random.randn(len(pos)))
    order = np.argsort(-v)
    snake = np.full((12, 9), -1)
    for rd in range(9):
        for s in range(12):
            t = slot[s if rd % 2 == 0 else 11 - s]
            cand = options_by_position(order, pos, free, v, locked[:, 0])
            p, _ = exchange(ro[t], count[t], v, cls, DW, cand, free, True, locked[:, 0])
            if p >= 0:
                snake[t, rd] = p
                ro[t, count[t]] = p
                count[t] += 1
                free[p] = False
    draft = ro.copy()
    place, home = np.zeros(len(pos), np.int64), np.full(len(pos), -1)
    starts = np.zeros((2, 5, 12))
    for t in range(12):
        seen = np.zeros(5, np.int64)
        mine = ro[t, : count[t]]
        for p in mine[np.argsort(-rv[mine, 0])]:
            c = cls[p]
            place[p], home[p] = min(seen[c], 11), t
            starts[1, c, place[p]] += nw
            seen[c] += 1
    # A rank-priced buy can overlap the simulated snake draft. Fill any
    # such vacancy from the best players still undrafted at that point.
    reserves = order[free[order]][:12]
    offers = np.full((12, 3, 24), -1)
    points = np.zeros((12, nw))
    th = np.zeros((12, nw, 5, 2))
    out = np.empty(9, np.int64)
    for w in range(nw):
        if w in (4, 8, 12):
            k = w // 4
            v = rv[:, k].copy()
            order = np.argsort(-v)
            priority = np.argsort(points.sum(1))
            done = np.zeros(12, np.bool_)
            for rd in range(8):
                cand = options_by_position(order, pos, free, v, locked[:, k])
                for t in priority:
                    if done[t]:
                        continue
                    p, i = exchange(ro[t], count[t], v, cls, DW, cand, free, False, locked[:, k])
                    if p < 0:
                        done[t] = True
                    else:
                        free[ro[t, i]] = True
                        ro[t, i] = p
                        free[p] = False
                        offers[t, k - 1, rd] = p
                if done.all():
                    break
            left = options_by_position(order, pos, free, v, locked[:, k])
            for t in range(12):
                offers[t, k - 1, 8:] = left
        for t in range(12):
            points[t, w] = lineup(ro[t], count[t], w, proj, act, pos, out, th[t, w])
            for p in out:
                if p >= 0 and home[p] == t:
                    starts[0, cls[p], place[p]] += 1
    return snake, reserves, offers, draft, th, points, starts
