import { ThemePicker, defaults } from './preferences'
import { Settings2, ShieldCheck } from 'lucide-react'
import { Star, History, Search, ArrowUpRight } from 'lucide-react'
import { pages, groups, all, details } from './registry'
import React, { useState as use, useEffect as effect } from 'react'
import { Dialog, B, Mark, Favorite, Session } from './shared'
function Art({ id }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 156 120"
      className="art"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g fill="currentColor" stroke="none" opacity=".12">
        <path d="M10 86 88 47l63 30-73 38z" />
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <circle key={n} cx={14 + n * 9} cy={37 - n * 4} r="1.7" />
        ))}
      </g>
      {id === 'data' ? (
        <g transform="rotate(-11 83 60)">
          <rect x="43" y="19" width="85" height="62" rx="8" fill="currentColor" opacity=".25" />
          <rect x="30" y="29" width="88" height="62" rx="8" fill="white" />
          <path d="M30 43h88M40 36h2m5 0h2M79 57h28m-28 9h18m-18 9h23" />
          <circle cx="55" cy="60" r="7" fill="currentColor" fillOpacity=".25" />
          <path d="M41 80q2-19 14-12 12-7 14 12z" fill="currentColor" fillOpacity=".25" />
          <circle cx="114" cy="86" r="18" fill="currentColor" />
          <path d="m105 86 6 6 12-13" stroke="white" strokeWidth="3" />
        </g>
      ) : id === 'mock' ? (
        <g>
          <path d="M28 86H16V41q0-8 8-8h18m84 4h13v49h-15" strokeDasharray="4 5" />
          {[74, 51, 28].map((y, i) => (
            <g key={y} transform={'translate(' + (28 + 6 * i) + ' ' + y + ') skewY(-6)'}>
              <rect width="84" height="23" rx="5" fill={i === 2 ? 'currentColor' : 'white'} />
              <circle cx="12" cy="12" r="3" fill={i === 2 ? 'white' : 'currentColor'} stroke="none" />
              <path d="M23 12h22m17 0h11" stroke={i === 2 ? 'white' : 'currentColor'} />
            </g>
          ))}
          <path d="m126 80-7 6 7 6M36 27l7 6-7 6" />
        </g>
      ) : (
        <g transform="rotate(8 78 60)">
          <rect x="29" y="29" width="62" height="72" rx="7" fill="white" />
          <path d="M39 43h39m-39 9h22m-22 9h26m-26 10h15m-15 9h25" opacity=".65" />
          <rect x="66" y="15" width="63" height="75" rx="7" fill="white" />
          <path d="M78 29h36M78 38h28m-28 28h38M78 75h20" />
          <rect
            x="73"
            y="45"
            rx="3"
            width="48"
            height="14"
            fill="currentColor"
            fillOpacity=".15"
            stroke="none"
          />
          <path d="M77 52h32M40 91h12m-6-6v12" strokeWidth="3" />
          <circle cx="118" cy="87" r="16" fill="currentColor" />
          <path d="M110 87h16" stroke="white" strokeWidth="3" />
        </g>
      )}
      <path d="M136 14v11m-5-5h10M17 61v8m-4-4h8" />
    </svg>
  )
}
export default function Overview({ id }) {
  const {
    stars,
    recents,
    clearRecent,
    find,
    navGroup,
    shortcuts,
    setShortcuts,
    appearance,
    go,
    openHelp,
    toggleNav,
  } = React.useContext(Session)
  const [draft, change] = use(null)
  const home = id === 'home',
    [category, set] = use('全部')
  effect(() => {
    if (home && navGroup) set(navGroup.name)
  }, [navGroup])
  const list = home
    ? category === '全部'
      ? all
      : groups.find((g) => g[0] === category)[1]
    : id === 'stars'
      ? stars
      : recents
  return (
    <div className="overview">
      <div className="homebar">
        <B i="panel" title="折叠或展开导航" c="icon pc" on={() => toggleNav(false)} />
        <B i="menu" title="工具导航" c="icon mobile" on={() => toggleNav(true)} />
        <h1>{pages[id][0]}</h1>
        <small className="local-label">
          <ShieldCheck size={15} />
          默认本地处理
        </small>
        <button aria-label="搜索工具或功能" className="finder" onClick={find}>
          <Search />
          <span>搜索工具或功能</span>
          <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <ThemePicker {...appearance} />
        <B c="icon" title="使用帮助" i="help" on={openHelp} />
      </div>
      {home && (
        <>
          <div className="chapter between">
            <h2>快捷操作</h2>
            <B c="flat configure" on={() => change(shortcuts)}>
              <Settings2 />
              自定义
            </B>
          </div>
          {draft && (
            <Dialog title="自定义快捷操作" close={() => change(null)}>
              <div className="slots">
                {draft.map((val, i) => (
                  <label key={i}>
                    位置 {i + 1}
                    <select
                      aria-label={'位置 ' + (i + 1)}
                      value={val}
                      onChange={(e) =>
                        change(draft.map((k, j) => (j === i ? e.target.value : k === e.target.value ? val : k)))
                      }
                    >
                      {groups.map(([title, ids]) => (
                        <optgroup key={title} label={title}>
                          {ids.map((k) => (
                            <option key={k} value={k}>
                              {pages[k][0]}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="between">
                <B c="flat" on={() => change(defaults)}>
                  恢复默认
                </B>
                <B
                  c="primary"
                  on={() => {
                    setShortcuts(draft)
                    change(null)
                  }}
                >
                  保存
                </B>
              </div>
            </Dialog>
          )}
          <div className="trio">
            {shortcuts.map((k, i) => {
              const [name, note] = {
                data: ['生成测试资料', '带着样本去校验'],
                diff: ['对比 JSON', '定位字段变化'],
                mock: ['模拟接口', '逐次查看响应'],
              }[k] || [pages[k][0], details[k].description]
              return (
                <button
                  key={k}
                  className={'jump j' + (defaults.includes(k) ? k : defaults[i])}
                  onClick={() => go(k)}
                >
                  <strong>{name}</strong>
                  <span>{note}</span>
                  <ArrowUpRight />
                  {defaults.includes(k) ? (
                    <Art id={k} />
                  ) : (
                    <span className="custom-art">
                      <Mark id={k} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          {(stars.length > 0 || recents.length > 0) && (
            <div className="resume">
              {[
                [stars, Star, '收藏', 'stars'],
                [recents, History, '最近', 'recent'],
              ].map(
                ([ids, Icon, label, route]) =>
                  ids.length > 0 && (
                    <div key={label}>
                      <button onClick={() => go(route)}>
                        <Icon />
                        {label}
                      </button>
                      {ids.slice(0, 5).map((k) => (
                        <button key={k} onClick={() => go(k)}>
                          {pages[k][0]}
                        </button>
                      ))}
                      {ids.length > 5 && <button onClick={() => go(route)}>全部 {ids.length}</button>}
                    </div>
                  ),
              )}
            </div>
          )}
        </>
      )}
      <div className="catalog">
        <div className="between">
          <h2>
            {home ? '全部工具' : id === 'stars' ? '已收藏' : '本次使用'}
            <small>{list.length}</small>
          </h2>
          {id === 'recent' && list.length > 0 && (
            <B c="flat" on={clearRecent}>
              清空记录
            </B>
          )}
        </div>
        {home && (
          <div className="filters">
            {['全部', ...groups.map((g) => g[0])].map((c) => (
              <button aria-pressed={category === c} key={c} onClick={() => set(c)}>
                {c}
              </button>
            ))}
          </div>
        )}
        {list.length === 0 && (
          <div className="blank">
            {id === 'stars' ? <Star /> : <History />}
            <h3>{id === 'stars' ? '还没有收藏' : '还没有打开过工具'}</h3>
            <p>
              {id === 'stars' ? '点击工具旁的星标，以后就能从这里打开。' : '这里只记录本次打开过的工具名称。'}
            </p>
            <B on={() => go('home')}>浏览工具</B>
          </div>
        )}
        <div className="toolgrid">
          {list.map((k) => (
            <div className="entry" key={k} style={{ '--tone': details[k].color }}>
              <button onClick={() => go(k)} aria-label={pages[k][0]} data-open={k}>
                <span className="glyph">
                  <Mark id={k} />
                </span>
                <span>
                  <b>{pages[k][0]}</b>
                  <small>{details[k].description}</small>
                </span>
              </button>
              <Favorite id={k} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
