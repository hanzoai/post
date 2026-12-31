// Native Hanzo Flows automation and MCP control surface for Post.
//
// Connects org channels (/v1/channel), CMS publishing (/v1/content/publish),
// and scheduled or triggered multi-channel distribution through Cloud's native
// hanzoai/tasks Flow engine (/v1/flows), plus MCP endpoints for autonomous agents.

import { useState } from 'react'
import { Text, XStack, YStack } from '@hanzo/ui'

import { api } from '~/api'
import { useHttp } from '~/client'
import { Act, Failed, Ready, Screen } from '~/page'
import {
  createFlow,
  runFlow,
  useChannelGroups,
  useFlows,
  why,
  type FlowRunResult,
} from '~/social'
import { Mark } from '~/status'

const fieldStyle = {
  minWidth: 0,
  background: 'transparent',
  border: '1px solid var(--border)',
  borderRadius: 8,
  padding: '6px 10px',
  outline: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: 13,
} as const

/** Automations page backed by native /v1/flows + /v1/flows/runs. */
export function Flows() {
  const http = useHttp()
  const flows = useFlows(http)
  const groups = useChannelGroups(http)

  const [group, setGroup] = useState('')
  const [cmsName, setCmsName] = useState('launch-post')
  const [cmsDocType, setCmsDocType] = useState<'Post' | 'Article' | 'Page'>('Post')
  const [schedule, setSchedule] = useState('0 17 * * 1-5')
  const [postText, setPostText] = useState('New update live on hanzo.ai')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [lastRun, setLastRun] = useState<FlowRunResult | null>(null)

  const buildCmsPostFlow = async () => {
    if (!http || busy) return
    setBusy(true)
    setNotice(null)
    try {
      const targetGroup = group.trim()
      const wf = await createFlow(http, {
        name: targetGroup ? `cms-publish-${targetGroup.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : 'cms-social-publish',
        description: 'Publish CMS entry and fan out via Post',
        enabled: true,
        data: {
          schema: 'hanzo.flow/v1',
          nodes: [
            { id: 'trigger', type: 'trigger', data: { defaults: { doctype: cmsDocType, name: cmsName } } },
            { id: 'cms', type: 'cms', data: { operation: 'publish', doctype: cmsDocType, name: cmsName } },
            {
              id: 'post',
              type: 'post',
              data: {
                content: postText,
                ...(targetGroup ? { group: targetGroup } : { channel: 'x' }),
              },
            },
            { id: 'out', type: 'output', data: { template: '{{cms.data.status}}:{{post.data.id}}' } },
          ],
          edges: [
            { source: 'trigger', target: 'cms' },
            { source: 'cms', target: 'post' },
            { source: 'post', target: 'out' },
          ],
        },
      })
      setNotice(`Created flow "${wf.name}" (${wf.id}).`)
      flows.again()
    } catch (e) {
      setNotice(why(e))
    } finally {
      setBusy(false)
    }
  }

  const buildScheduledFlow = async () => {
    if (!http || busy) return
    setBusy(true)
    setNotice(null)
    try {
      const targetGroup = group.trim()
      const wf = await createFlow(http, {
        name: targetGroup ? `scheduled-post-${targetGroup.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : 'scheduled-group-post',
        description: 'Recurring scheduled send through Hanzo Tasks queue',
        schedule: schedule.trim() || undefined,
        enabled: true,
        data: {
          schema: 'hanzo.flow/v1',
          nodes: [
            { id: 'trigger', type: 'trigger', data: { cron: schedule.trim() } },
            {
              id: 'post',
              type: 'post',
              data: {
                content: postText,
                ...(targetGroup ? { group: targetGroup } : { channel: 'x' }),
              },
            },
            { id: 'out', type: 'output', data: { template: '{{post.data.id}}' } },
          ],
          edges: [
            { source: 'trigger', target: 'post' },
            { source: 'post', target: 'out' },
          ],
        },
      })
      setNotice(`Scheduled flow "${wf.name}" (${wf.id}).`)
      flows.again()
    } catch (e) {
      setNotice(why(e))
    } finally {
      setBusy(false)
    }
  }

  const trigger = async (id: string) => {
    if (!http || busy) return
    setBusy(true)
    setNotice(null)
    try {
      const res = await runFlow(http, id)
      setLastRun(res)
    } catch (e) {
      setNotice(why(e))
    } finally {
      setBusy(false)
    }
  }

  const list = flows.it ?? []
  const groupNames = (groups.it ?? []).map((g) => g.name).filter(Boolean)

  return (
    <Ready>
      <Screen
        title="Flows"
        says="Automate publishing across org channels and CMS with native Hanzo Flows, or connect agents via MCP."
      >
        {notice ? (
          <XStack p="$3" rounded="$3" borderWidth={1} borderColor="$borderColor" items="center" gap="$3">
            <Text fontSize="$2" color="$ink" flex={1}>
              {notice}
            </Text>
            <Act onPress={() => setNotice(null)}>Dismiss</Act>
          </XStack>
        ) : null}

        {lastRun ? (
          <XStack p="$3" rounded="$3" borderWidth={1} borderColor="$borderColor" items="center" gap="$3">
            <Mark of={lastRun.status === 'completed' ? 'up' : 'moving'} says={lastRun.status} />
            <Text fontSize="$2" color="$ink" flex={1}>
              Run {lastRun.id}: {lastRun.summary || lastRun.error || lastRun.status}
            </Text>
          </XStack>
        ) : null}

        <YStack gap="$3" p="$4" rounded="$3" borderWidth={1} borderColor="$borderColor">
          <Text fontSize="$3" fontWeight="500" color="$ink">
            Create Flow automation
          </Text>
          <XStack gap="$2" flexWrap="wrap" items="center">
            <select
              aria-label="Target team member or brand group"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              style={fieldStyle}
            >
              <option value="">Default network (X)</option>
              {groupNames.map((g) => (
                <option key={g} value={g}>
                  Group: {g}
                </option>
              ))}
            </select>
            <select
              aria-label="CMS DocType"
              value={cmsDocType}
              onChange={(e) => setCmsDocType(e.target.value as 'Post' | 'Article' | 'Page')}
              style={fieldStyle}
            >
              <option value="Post">CMS Post</option>
              <option value="Article">CMS Article</option>
              <option value="Page">CMS Page</option>
            </select>
            <input
              aria-label="CMS item slug"
              value={cmsName}
              onChange={(e) => setCmsName(e.target.value)}
              placeholder="CMS document slug"
              style={{ ...fieldStyle, flex: 1, minWidth: 160 }}
            />
            <input
              aria-label="Cron schedule"
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="Cron (e.g. 0 17 * * 1-5)"
              style={{ ...fieldStyle, minWidth: 150 }}
            />
          </XStack>
          <input
            aria-label="Flow post message"
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            placeholder="Message posted to connected channels"
            style={{ ...fieldStyle, width: '100%' }}
          />
          <XStack gap="$2" flexWrap="wrap">
            <Act onPress={() => void buildCmsPostFlow()} disabled={busy || !postText.trim()} loud>
              {busy ? 'Saving…' : 'Create CMS + Post Flow'}
            </Act>
            <Act onPress={() => void buildScheduledFlow()} disabled={busy || !postText.trim()}>
              {busy ? 'Saving…' : 'Create Scheduled Flow'}
            </Act>
          </XStack>
        </YStack>

        <YStack gap="$2">
          <Text fontSize="$3" fontWeight="500" color="$ink">
            Active org flows ({list.length})
          </Text>
          {flows.failed ? <Failed what="the flows" why={flows.failed} /> : null}
          {list.length === 0 ? (
            <Text fontSize="$2" color="$quiet">
              No flows yet. Create one above to automate CMS distribution or scheduled group posts.
            </Text>
          ) : (
            list.map((wf) => (
              <XStack key={wf.id} p="$3" rounded="$3" borderWidth={1} borderColor="$borderColor" items="center" gap="$3" flexWrap="wrap">
                <YStack flex={1} minW={200} gap="$1">
                  <Text fontSize="$2" fontWeight="500" color="$ink">
                    {wf.name}
                  </Text>
                  <Text fontSize="$1" color="$quiet">
                    {wf.description || wf.id} {wf.schedule ? `· ${wf.schedule}` : ''}
                  </Text>
                </YStack>
                <Mark of={wf.enabled ? 'up' : 'quiet'} says={wf.enabled ? 'enabled' : 'disabled'} />
                <Act onPress={() => void trigger(wf.id)} disabled={busy}>
                  Run now
                </Act>
              </XStack>
            ))
          )}
        </YStack>

        <YStack gap="$2" p="$4" rounded="$3" borderWidth={1} borderColor="$borderColor">
          <Text fontSize="$3" fontWeight="500" color="$ink">
            MCP endpoints
          </Text>
          <Text fontSize="$1" color="$soft">
            Connect bots or Claude to publish to any org channel or group using your API key:
          </Text>
          <Text fontSize="$1" color="$ink">
            {`${api()}/v1/mcp`} · https://post.hanzo.ai/mcp
          </Text>
        </YStack>
      </Screen>
    </Ready>
  )
}
