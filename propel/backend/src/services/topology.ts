import { Pole, Transformer } from '../types';

export interface NetworkGraphNode {
  pole: Pole;
  parent_id: string | null;
  children_ids: string[];
  is_explicit: boolean;
}

export class TopologyService {
  private poles: Map<string, Pole> = new Map();
  private dtMap: Map<string, Transformer> = new Map();
  private graph: Map<string, NetworkGraphNode> = new Map();
  private dtPolesMap: Map<string, string[]> = new Map();
  private feederDTsMap: Map<string, string[]> = new Map();

  public loadNetwork(poles: Pole[], transformers: Transformer[]) {
    this.poles.clear();
    this.dtMap.clear();
    this.graph.clear();
    this.dtPolesMap.clear();
    this.feederDTsMap.clear();

    for (const dt of transformers) {
      this.dtMap.set(dt.dt_id, dt);
      if (!this.feederDTsMap.has(dt.feeder_id)) {
        this.feederDTsMap.set(dt.feeder_id, []);
      }
      this.feederDTsMap.get(dt.feeder_id)!.push(dt.dt_id);
    }

    for (const pole of poles) {
      this.poles.set(pole.pole_id, pole);
      if (!this.dtPolesMap.has(pole.dt_id)) {
        this.dtPolesMap.set(pole.dt_id, []);
      }
      this.dtPolesMap.get(pole.dt_id)!.push(pole.pole_id);
    }

    // Build graph for each DT
    for (const [dtId, poleIds] of this.dtPolesMap.entries()) {
      const dtPolesList = poleIds.map(id => this.poles.get(id)!).filter(Boolean);
      const dtInfo = this.dtMap.get(dtId);
      this.buildDTGraph(dtId, dtPolesList, dtInfo);
    }
  }

  private buildDTGraph(dtId: string, dtPoles: Pole[], dtInfo?: Transformer) {
    if (dtPoles.length === 0) return;

    // Check if explicit topology exists for this DT (i.e. parent_pole_id present on most poles)
    const explicitCount = dtPoles.filter(p => p.parent_pole_id !== undefined && p.parent_pole_id !== null).length;
    const isExplicit = explicitCount > 0 && (explicitCount / dtPoles.length) >= 0.5;

    if (isExplicit) {
      // Tier 1: Explicit Graph
      for (const pole of dtPoles) {
        this.graph.set(pole.pole_id, {
          pole,
          parent_id: pole.parent_pole_id || null,
          children_ids: [],
          is_explicit: true
        });
      }
      // Populate children
      for (const pole of dtPoles) {
        if (pole.parent_pole_id && this.graph.has(pole.parent_pole_id)) {
          this.graph.get(pole.parent_pole_id)!.children_ids.push(pole.pole_id);
        }
      }
    } else {
      // Tier 2: Geometric Minimum Spanning Tree (MST) Inference
      const rootLat = dtInfo ? dtInfo.lat : dtPoles[0].lat;
      const rootLon = dtInfo ? dtInfo.lon : dtPoles[0].lon;

      // Find pole closest to DT root
      let rootPole = dtPoles[0];
      let minDistToDT = Infinity;
      for (const p of dtPoles) {
        const d = this.haversineDistance(rootLat, rootLon, p.lat, p.lon);
        if (d < minDistToDT) {
          minDistToDT = d;
          rootPole = p;
        }
      }

      // Prim's algorithm for MST starting at rootPole
      const visited = new Set<string>();
      visited.add(rootPole.pole_id);

      this.graph.set(rootPole.pole_id, {
        pole: rootPole,
        parent_id: null,
        children_ids: [],
        is_explicit: false
      });

      const unvisited = dtPoles.filter(p => p.pole_id !== rootPole.pole_id);

      while (unvisited.length > 0) {
        let bestParentId: string | null = null;
        let bestChildIdx = -1;
        let minEdgeDist = Infinity;

        for (const parentId of visited) {
          const pNode = this.graph.get(parentId)!;
          for (let i = 0; i < unvisited.length; i++) {
            const candidate = unvisited[i];
            const dist = this.haversineDistance(pNode.pole.lat, pNode.pole.lon, candidate.lat, candidate.lon);
            if (dist < minEdgeDist) {
              minEdgeDist = dist;
              bestParentId = parentId;
              bestChildIdx = i;
            }
          }
        }

        if (bestParentId && bestChildIdx !== -1) {
          const childPole = unvisited.splice(bestChildIdx, 1)[0];
          visited.add(childPole.pole_id);

          this.graph.get(bestParentId)!.children_ids.push(childPole.pole_id);
          this.graph.set(childPole.pole_id, {
            pole: childPole,
            parent_id: bestParentId,
            children_ids: [],
            is_explicit: false
          });
        } else {
          break; // Safety breakout if disconnected
        }
      }
    }
  }

  public haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3; // meters
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
    const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Distance in meters
  }

  public getPole(poleId: string): Pole | undefined {
    return this.poles.get(poleId);
  }

  public getGraphNode(poleId: string): NetworkGraphNode | undefined {
    return this.graph.get(poleId);
  }

  public getDTPoles(dtId: string): string[] {
    return this.dtPolesMap.get(dtId) || [];
  }

  public getFeederDTs(feederId: string): string[] {
    return this.feederDTsMap.get(feederId) || [];
  }

  public getAllPoles(): Pole[] {
    return Array.from(this.poles.values());
  }

  public getAllDTs(): Transformer[] {
    return Array.from(this.dtMap.values());
  }

  public getDT(dtId: string): Transformer | undefined {
    return this.dtMap.get(dtId);
  }

  // Find downstream descendant poles for graph traversal
  public getDownstreamPoles(rootPoleId: string): string[] {
    const result: string[] = [];
    const queue: string[] = [rootPoleId];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      result.push(curr);
      const node = this.graph.get(curr);
      if (node) {
        queue.push(...node.children_ids);
      }
    }

    return result;
  }
}

export const topologyService = new TopologyService();
