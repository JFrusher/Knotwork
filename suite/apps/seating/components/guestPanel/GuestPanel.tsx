import { useMemo, useState, type MouseEvent } from 'react'
import { useStore } from '../../store/useStore'
import Icon from '../ui/Icon'
import IconButton from '../ui/IconButton'
import Button from '../ui/Button'
import GuestCard from './GuestCard'
import { FirstQuestions } from '@/components/guests/FirstQuestions'
import { sharedPlace } from '@/lib/guests/places'
import GroupBlock from './GroupBlock'
import FamilyBlock from './FamilyBlock'
import GuestSearch from './GuestSearch'
import ContextMenu, { type MenuItem } from '../ui/ContextMenu'
import { useGuestImport } from '@/components/shell/guestImportPanel'
import { matchesSearch, matchesFilters } from '../../utils/guestFilters'
import { isComing } from '@/lib/model/slices'
import { useKnotworkStore } from '@/lib/store/useKnotworkStore'
import { readSeatingBrief } from '@/lib/seating/brief'
import { pinGuest, unpinGuest } from '../../utils/pinning'
import type { ShownFamily, ShownGroup, ShownSubgroup } from './tree'
import type { Guest } from '../../store/types'
import styles from './GuestPanel.module.css'
import { useEveningOnly } from '@/lib/rsvp/useEveningOnly'

/**
 * The wedding's names, shown. They are changed in the Data panel only: this
 * used to rename the wedding in place, and so did Timeline and the Data panel,
 * each writing its own copy back over the others.
 */
function WeddingName() {
  const name = useStore((s) => s.meta.weddingName)
  return <p className={styles.name}>{name}</p>
}

export default function GuestPanel() {
  // The suite's one importer — Seating's own was removed with its different rules.
  const showImport = useGuestImport((s) => s.show)
  const guests = useStore((s) => s.guests)
  const evening = useEveningOnly()
  const groups = useStore((s) => s.groups)
  const subgroups = useStore((s) => s.subgroups)
  const families = useStore((s) => s.families)
  const search = useStore((s) => s.search)
  const filters = useStore((s) => s.filters)
  const selection = useStore((s) => s.selection)
  const selectedGuestIds = useStore((s) => s.selectedGuestIds)
  const select = useStore((s) => s.select)
  const createGroup = useStore((s) => s.createGroup)
  const familyFrom = useStore((s) => s.familyFrom)
  const createEmptyGroup = useStore((s) => s.createEmptyGroup)
  const createFamily = useStore((s) => s.createFamily)
  const clearSelection = useStore((s) => s.clearSelection)
  const removeFromGroup = useStore((s) => s.removeFromGroup)
  const removeFromFamily = useStore((s) => s.removeFromFamily)
  const unassignGuest = useStore((s) => s.unassignGuest)
  const addToast = useStore((s) => s.addToast)
  const removeGuest = useStore((s) => s.removeGuest)
  const removeGuests = useStore((s) => s.removeGuests)
  const openModal = useStore((s) => s.openModal)
  const addGuest = useStore((s) => s.addGuest)
  const togglePanel = useStore((s) => s.togglePanel)

  const pins = useKnotworkStore((s) => readSeatingBrief(s.doc).pins)
  const [cardMenu, setCardMenu] = useState<{ x: number; y: number; guestId: string } | null>(null)

  // Create a blank guest and open it in the inspector for editing.
  const handleAddGuest = () => {
    openModal('confirm', {
      title: 'Add guest',
      message: 'Add a new guest to the list?',
      confirmLabel: 'Add guest',
      onConfirm: () => {
        const cmd = addGuest()
        if (cmd?.meta?.newGuestId) {
          select('guest', cmd.meta.newGuestId)
          if (!useStore.getState().panels.right) togglePanel('right')
        }
      },
    })
  }

  // Create an empty group; it appears in the list (and the inspector dropdown)
  // ready to receive guests.
  const handleNewGroup = () => createEmptyGroup()
  const handleNewFamily = () => createFamily()

  const { visibleGroups, standaloneFamilies, ungrouped, total, unassigned } = useMemo(() => {
    const list = Object.values(guests)
    const groupArr = Object.values(groups).sort((a, b) =>
      String(a.name).localeCompare(String(b.name))
    )
    const subgroupArr = Object.values(subgroups)
    const familyArr = Object.values(families)
    // A household is drawn inside a group only while all of it is there.
    const home = new Map(familyArr.map((f) => [f.id, sharedPlace(f.id, guests)]))
    const nested = (m: Guest) => Boolean(m.familyId && groups[home.get(m.familyId)?.groupId ?? ''])
    const showEmpty = !search && !filters.length
    const shown = (g: Guest) => {
      const names = [groups[g.groupId ?? '']?.name, subgroups[g.subgroupId ?? '']?.name, families[g.familyId ?? '']?.name]
      return matchesSearch(g, names, search) && matchesFilters(g, filters, evening)
    }

    const vGroups = groupArr
      .map((group): ShownGroup => {
        const allMembers = (group.memberIds || [])
          .map((id) => guests[id])
          .filter(Boolean)
          .filter(shown)

        // Build subgroup sections: each subgroup with its matching members,
        // and any families nested inside that subgroup.
        const groupSubgroups = subgroupArr.filter((sg) => sg.parentGroupId === group.id)
        const sgIdSet = new Set(groupSubgroups.map((sg) => sg.id))
        const vSubgroups = groupSubgroups
          .map((sg): ShownSubgroup => {
            const sgAllMembers = allMembers.filter((m) => m.subgroupId === sg.id)
            const sgFamilies = familyArr.filter((f) => home.get(f.id)!.subgroupId === sg.id)
            const vFamilies = sgFamilies
              .map((f): ShownFamily => ({ family: f, members: sgAllMembers.filter((m) => m.familyId === f.id) }))
              .filter((vf) => vf.members.length > 0 || showEmpty)
            return {
              subgroup: sg,
              members: sgAllMembers.filter((m) => !nested(m)),
              families: vFamilies,
            }
          })
          .filter(
            (vs) =>
              vs.members.length > 0 ||
              vs.families.some((vf) => vf.members.length > 0) ||
              showEmpty
          )

        // Households all in this group but not all in one of its subgroups.
        const groupFamilies = familyArr.filter((f) => {
          const at = home.get(f.id)!
          return at.groupId === group.id && !sgIdSet.has(at.subgroupId ?? '')
        })
        const vGroupFamilies = groupFamilies
          .map((f) => ({ family: f, members: allMembers.filter((m) => m.familyId === f.id) }))
          .filter((vf) => vf.members.length > 0 || showEmpty)

        // Direct members: in the group, not shown in a subgroup or a household.
        const directMembers = allMembers.filter((m) => !(m.subgroupId && sgIdSet.has(m.subgroupId)) && !nested(m))

        return { group, members: directMembers, subgroups: vSubgroups, families: vGroupFamilies }
      })
      .filter(
        (vg) =>
          vg.members.length > 0 ||
          vg.subgroups.some(
            (vs) => vs.members.length > 0 || vs.families.some((vf) => vf.members.length > 0)
          ) ||
          vg.families.some((vf) => vf.members.length > 0) ||
          (!search && (vg.group.memberIds || []).length === 0)
      )

    // Households not all in one group stand on their own, holding whoever is in none.
    const standalone = familyArr
      .filter((f) => !groups[home.get(f.id)!.groupId ?? ''])
      .map((f): ShownFamily => ({
        family: f,
        members: (f.memberIds || [])
          .map((id) => guests[id])
          .filter((g) => g && !groups[g.groupId ?? ''])
          .filter(shown),
      }))
      .filter((vf) => vf.members.length > 0 || (showEmpty && (vf.family.memberIds || []).length === 0))
      .sort((a, b) => String(a.family.name).localeCompare(String(b.family.name)))

    const ung = list
      .filter((g) => !g.groupId || !groups[g.groupId])
      .filter((g) => !g.familyId || !families[g.familyId])
      .filter(shown)
      .sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)))

    return {
      visibleGroups: vGroups,
      standaloneFamilies: standalone,
      ungrouped: ung,
      total: list.length,
      unassigned: list.filter((g) => isComing(g) && !evening.has(g.id) && !g.assignedTableId).length,
    }
  }, [guests, groups, subgroups, families, search, filters, evening])

  const selectedGuestId = selection.type === 'guest' ? selection.id : null
  const selectedSet = useMemo(() => new Set(selectedGuestIds), [selectedGuestIds])

  const onCardContextMenu = (guestId: string, e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setCardMenu({ x: e.clientX, y: e.clientY, guestId })
  }

  const cardMenuItems = useMemo((): MenuItem[] => {
    if (!cardMenu) return []
    const g = guests[cardMenu.guestId]
    if (!g) return []
    const multi = selectedGuestIds.length > 1 && selectedGuestIds.includes(g.id)
    const items: Array<MenuItem | '' | null | false> = [
      { label: 'Edit details', icon: 'user', onClick: () => select('guest', g.id) },
      // Dragging a household member moves the whole household; the inspector's table
      // choice moves just them. This takes you there.
      !multi &&
        g.familyId && {
          label: 'Seat on their own…',
          icon: 'user',
          onClick: () => {
            select('guest', g.id)
            requestAnimationFrame(() => document.getElementById(`seat-choice-${g.id}`)?.focus())
          },
        },
      multi && {
        label: `Group ${selectedGuestIds.length} selected`,
        icon: 'users',
        onClick: () => {
          createGroup(selectedGuestIds)
          clearSelection()
        },
      },
      multi && {
        label: `Household from ${selectedGuestIds.length} selected`,
        icon: 'users',
        onClick: () => {
          familyFrom(selectedGuestIds)
          clearSelection()
        },
      },
      g.familyId && {
        label: 'Remove from household',
        icon: 'x',
        onClick: () => removeFromFamily(g.id),
      },
      g.groupId && {
        label: 'Remove from group',
        icon: 'x',
        onClick: () => removeFromGroup(g.id),
      },
      pins[g.id]
        ? { label: 'Unpin', icon: 'pin', onClick: () => unpinGuest(g.id) }
        : g.assignedTableId && {
            label: 'Pin to this table',
            icon: 'pin',
            onClick: () => {
              const why = pinGuest(g.id, g.assignedTableId!)
              if (why) addToast({ type: 'error', message: why })
            },
          },
      g.assignedTableId && {
        label: 'Unassign from table',
        icon: 'x',
        onClick: () => unassignGuest(g.id),
      },
      { separator: true },
      // Fixed 2026-08-08: these fired removeGuest/removeGuests directly with no
      // confirmation, inconsistent with the identical delete in
      // GuestInspector, which does confirm.
      multi
        ? {
            label: `Delete ${selectedGuestIds.length} selected`,
            icon: 'trash',
            danger: true,
            onClick: () =>
              openModal('confirm', {
                title: 'Delete guests?',
                message: `${selectedGuestIds.length} guests will be permanently removed from the plan.`,
                confirmLabel: 'Delete guests',
                danger: true,
                onConfirm: () => {
                  removeGuests(selectedGuestIds)
                  clearSelection()
                },
              }),
          }
        : {
            label: 'Delete guest',
            icon: 'trash',
            danger: true,
            onClick: () =>
              openModal('confirm', {
                title: 'Delete guest?',
                message: `"${g.fullName}" will be permanently removed from the plan.`,
                confirmLabel: 'Delete guest',
                danger: true,
                onConfirm: () => removeGuest(g.id),
              }),
          },
    ]
    return items.filter((it): it is MenuItem => Boolean(it))
  }, [
    cardMenu,
    guests,
    selectedGuestIds,
    select,
    createGroup,
    familyFrom,
    clearSelection,
    removeFromGroup,
    removeFromFamily,
    unassignGuest,
    pins,
    addToast,
    removeGuest,
    removeGuests,
    openModal,
  ])

  const hasGuests = total > 0
  // Fixed 2026-08-08: standaloneFamilies was omitted here, so a search matching
  // only an ungrouped household showed "No guests match" directly above the
  // actual matching results.
  const noResults =
    hasGuests &&
    visibleGroups.length === 0 &&
    standaloneFamilies.length === 0 &&
    ungrouped.length === 0

  return (
    <div data-tour="seating.guests" className={styles.panel}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <WeddingName />
          <div className={styles.headerActions}>
            <IconButton icon="plus" label="Add guest" onDark onClick={handleAddGuest} />
            <IconButton
              data-tour="seating.import"
              icon="upload"
              label="Import guests"
              onDark
              onClick={showImport}
            />
          </div>
        </div>
        <p className={styles.stats}>
          {total} {total === 1 ? 'guest' : 'guests'}
          {hasGuests && <span className={styles.dot}> · </span>}
          {hasGuests && <span>{unassigned} unassigned</span>}
        </p>
      </header>

      {hasGuests && <GuestSearch />}

      <div className={styles.scroll}>
        <FirstQuestions about="seating" />

        {/* No flash of this prompt for a list that is on its way: Seating
            renders only once the wedding has been read, and its guests are
            the wedding's from the first frame. */}
        {!hasGuests && (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}>
              <Icon name="users" size={28} />
            </div>
            <p className={styles.emptyTitle}>Start by importing your guest list</p>
            <Button variant="primary" icon="upload" onClick={showImport}>
              Import CSV
            </Button>
            <p className={styles.emptyNote}>
              Have a Joy, Zola, or spreadsheet export? We&rsquo;ll help you map the columns.
            </p>
          </div>
        )}

        {noResults && (
          <p className={styles.noResults}>No guests match your search or filters.</p>
        )}

        {hasGuests && (
          <div className={styles.groupsBar}>
            <span className={styles.sectionLabel}>Groups</span>
            <button type="button" className={styles.newGroupBtn} onClick={handleNewGroup}>
              <Icon name="plus" size={12} /> New group
            </button>
          </div>
        )}

        {visibleGroups.length > 0 && (
          <section className={styles.section}>
            {visibleGroups.map(({ group, members, subgroups: vSubgroups, families: vFamilies }) => (
              <GroupBlock
                key={group.id}
                group={group}
                members={members}
                subgroups={vSubgroups}
                families={vFamilies}
                selectedGuestId={selectedGuestId}
                selectedSet={selectedSet}
                onCardContextMenu={onCardContextMenu}
              />
            ))}
          </section>
        )}

        {hasGuests && (
          <div className={styles.groupsBar}>
            <span className={styles.sectionLabel}>Households</span>
            <button type="button" className={styles.newGroupBtn} onClick={handleNewFamily}>
              <Icon name="plus" size={12} /> New household
            </button>
          </div>
        )}

        {standaloneFamilies.length > 0 && (
          <section className={styles.section}>
            {standaloneFamilies.map(({ family, members }) => (
              <FamilyBlock
                key={family.id}
                family={family}
                members={members}
                selectedGuestId={selectedGuestId}
                selectedSet={selectedSet}
                onCardContextMenu={onCardContextMenu}
              />
            ))}
          </section>
        )}

        {ungrouped.length > 0 && (
          <section className={styles.section}>
            {visibleGroups.length > 0 && <p className={styles.sectionLabel}>Other guests</p>}
            <div className={styles.flatList}>
              {ungrouped.map((g) => (
                <GuestCard
                  key={g.id}
                  guest={g}
                  selected={selectedGuestId === g.id}
                  multiSelected={selectedSet.has(g.id)}
                  onContextMenu={(e) => onCardContextMenu(g.id, e)}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {cardMenu && (
        <ContextMenu
          x={cardMenu.x}
          y={cardMenu.y}
          items={cardMenuItems}
          onClose={() => setCardMenu(null)}
        />
      )}
    </div>
  )
}
