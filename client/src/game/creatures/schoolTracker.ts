/**
 * Piranha School Tracker — pure TypeScript state tracker for coordinated
 * 3–5 piranha schools.
 *
 * Awards the `+25` pts `"SCHOOL CLEARED! +25"` bonus ONLY when every fish in the
 * school was killed by the player (`killedCount === totalCount && !tainted`).
 * If any member reaches the diver (or otherwise escapes un-killed), the school
 * is marked `tainted` and never awards the wipe bonus.
 */

export interface SchoolRecord {
  readonly schoolId: number;
  readonly totalCount: number;
  killedCount: number;
  resolvedCount: number;
  tainted: boolean;
  bonusAwarded: boolean;
}

export interface SchoolResolution {
  readonly schoolClearedBonus: boolean;
  readonly bonusPoints: number;
}

export class PiranhaSchoolTracker {
  private readonly schools = new Map<number, SchoolRecord>();
  private readonly bonusPts: number;

  constructor(bonusPts = 25) {
    this.bonusPts = bonusPts;
  }

  registerSchool(schoolId: number, totalCount: number): void {
    if (totalCount <= 0) return;
    this.schools.set(schoolId, {
      schoolId,
      totalCount,
      killedCount: 0,
      resolvedCount: 0,
      tainted: false,
      bonusAwarded: false,
    });
  }

  /** Record a player kill (typed completion or player Shark Zapper blast). */
  onMemberKilledByPlayer(schoolId: number | undefined): SchoolResolution {
    if (schoolId === undefined) {
      return { schoolClearedBonus: false, bonusPoints: 0 };
    }
    const rec = this.schools.get(schoolId);
    if (!rec) {
      return { schoolClearedBonus: false, bonusPoints: 0 };
    }

    rec.killedCount++;
    rec.resolvedCount++;

    const clearedCleanly =
      !rec.tainted && !rec.bonusAwarded && rec.killedCount >= rec.totalCount;

    if (clearedCleanly) {
      rec.bonusAwarded = true;
    }

    if (rec.resolvedCount >= rec.totalCount) {
      this.schools.delete(schoolId);
    }

    return {
      schoolClearedBonus: clearedCleanly,
      bonusPoints: clearedCleanly ? this.bonusPts : 0,
    };
  }

  /** Taint the school when any member hits the diver so the wipe bonus cannot fire. */
  onMemberReachedDiver(schoolId: number | undefined): void {
    if (schoolId === undefined) return;
    const rec = this.schools.get(schoolId);
    if (!rec) return;

    rec.tainted = true;
    rec.resolvedCount++;

    if (rec.resolvedCount >= rec.totalCount) {
      this.schools.delete(schoolId);
    }
  }

  reset(): void {
    this.schools.clear();
  }

  get activeSchoolCount(): number {
    return this.schools.size;
  }
}
