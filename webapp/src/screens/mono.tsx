/** 角色与人物 */
import {
  fetchCharacterCasts,
  fetchMono,
  fetchPersonCasts,
  fetchPersonWorks,
  type MonoKind
} from '../lib/api'
import { titleOf } from '../lib/format'
import { setCollected } from '../lib/community'
import { mutate, useQuery } from '../lib/query'
import { push } from '../lib/router'
import type { Mono as MonoData } from '../lib/types'
import { BBCode } from '../ui/bbcode'
import { Collapsible, Header, IconButton, Section, Status } from '../ui/common'
import { requireLogin } from '../ui/composer'
import { Cover } from '../ui/image'
import { MonoCard, SubjectCard } from '../ui/items'
import { showMenu, toast, toastError } from '../ui/overlay'
import { Scroll } from '../ui/scroll'
import { share } from '../ui/share'
import { useReady } from '../ui/stack'
import { Infobox } from './subject'

const HOUR = 60 * 60 * 1000

interface Props {
  kind: MonoKind
  id: number
  title?: string
  cover?: string
}

export function Mono({ kind, id, title, cover }: Props) {
  const mono = useQuery(`mono|${kind}|${id}`, () => fetchMono(kind, id), { ttl: HOUR })
  const isReady = useReady()
  const { data } = mono
  const name = data ? titleOf(data) : title || ''
  const openTopic = () => push('Topic', { kind, id, title: name })
  const url = `https://bgm.tv/${kind}/${id}`
  const isCollected = !!data?.collectedAt

  const toggleCollected = async () => {
    if (!requireLogin()) return
    const apply = (isOn: boolean) =>
      mutate<MonoData>(`mono|${kind}|${id}`, value => ({
        ...value,
        collectedAt: isOn ? Math.floor(Date.now() / 1000) : undefined
      }))
    apply(!isCollected)
    try {
      await setCollected(`${kind}s/${id}`, !isCollected)
      toast(isCollected ? '已取消收藏' : '已收藏')
    } catch (error) {
      apply(isCollected)
      toastError(error)
    }
  }

  const openMenu = () =>
    showMenu([
      { label: '讨论', icon: 'message', onSelect: openTopic },
      kind === 'character' && {
        label: '小圣杯',
        icon: 'coin',
        onSelect: () => push('TinygrailChara', { id, title: name })
      },
      { label: '分享', icon: 'share', onSelect: () => share(name, url) },
      {
        label: '在浏览器中打开',
        icon: 'external',
        onSelect: () => window.open(url, '_blank', 'noopener')
      }
    ])

  return (
    <div class='screen'>
      <Header
        title={<span>{name}</span>}
        right={
          <>
            <IconButton
              name={isCollected ? 'heart' : 'heart-outline'}
              label={isCollected ? '取消收藏' : '收藏'}
              onClick={toggleCollected}
            />
            <IconButton name='more' label='更多' onClick={openMenu} />
          </>
        }
      />
      <Scroll onRefresh={mono.refresh}>
        <div class='mono-head'>
          <h2>
            {name}
            {data && data.name !== name && (
              <small class='sub'> {titleOf({ name: data.name })}</small>
            )}
          </h2>
          <Cover src={data?.images?.large || cover} width={190} ratio={1.35} isZoomable isEager />
        </div>
        {data && isReady ? (
          <>
            <div class='text'>
              <Collapsible height={180}>
                <Infobox items={data.infobox} />
              </Collapsible>
              {data.summary && (
                <Collapsible>
                  <BBCode>{data.summary}</BBCode>
                </Collapsible>
              )}
            </div>
            {kind === 'character' ? <CharacterCasts id={id} /> : <PersonWorks id={id} />}
            <div class='mono-topic'>
              <button class='button button-wide' onClick={openTopic}>
                讨论{data.comment ? ` (${data.comment})` : ''}
              </button>
            </div>
          </>
        ) : (
          <Status {...mono} data={undefined} />
        )}
      </Scroll>
    </div>
  )
}

const ROLES = ['', '主角', '配角', '客串']

function CharacterCasts({ id }: { id: number }) {
  const { data } = useQuery(`character-casts|${id}`, () => fetchCharacterCasts(id), { ttl: HOUR })
  if (!data?.data.length) return null
  const persons = new Map(
    data.data.flatMap(item => item.casts.map(cast => [cast.person.id, cast.person] as const))
  )
  return (
    <>
      <Section title='出演'>
        <div class='hscroll'>
          {data.data.map(({ subject, type }) => (
            <SubjectCard key={subject.id} subject={subject} note={ROLES[type] || ''} />
          ))}
        </div>
      </Section>
      {persons.size > 0 && (
        <Section title='声优 / 演员'>
          <div class='hscroll'>
            {[...persons.values()].map(person => (
              <MonoCard key={person.id} kind='person' mono={person} />
            ))}
          </div>
        </Section>
      )}
    </>
  )
}

function PersonWorks({ id }: { id: number }) {
  const works = useQuery(`person-works|${id}`, () => fetchPersonWorks(id), { ttl: HOUR })
  const casts = useQuery(`person-casts|${id}`, () => fetchPersonCasts(id), { ttl: HOUR })
  return (
    <>
      {!!casts.data?.data.length && (
        <Section title='出演角色'>
          <div class='hscroll'>
            {casts.data.data.map(({ character, relations }) => (
              <MonoCard
                key={character.id}
                kind='character'
                mono={character}
                note={relations.length ? titleOf(relations[0].subject) : ''}
              />
            ))}
          </div>
        </Section>
      )}
      {!!works.data?.data.length && (
        <Section title='参与作品'>
          <div class='hscroll'>
            {works.data.data.map(({ subject, positions }) => (
              <SubjectCard
                key={subject.id}
                subject={subject}
                note={positions.map(({ type }) => type.cn).join('、')}
              />
            ))}
          </div>
        </Section>
      )}
    </>
  )
}
