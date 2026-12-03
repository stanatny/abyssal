import * as THREE from "three";

const equalElements = (snapshot, matrix) => {
  const values = matrix.elements;
  for (let i = 0; i < 16; i++)
    if (!Object.is(snapshot[i], values[i])) return false;
  return true;
};

/**
 * 只收纳本地变换/实例数据/结构不可变的静态后代，允许visible和GPU时钟变化。
 * 有意修改嵌套后代时，先刷新其必要的本地矩阵，再显式invalidate；事件不冒泡。
 * 不用于骨骼、CPU动画或整个ocean。世界查询保持Three原实现，父级变换仍完整传播。
 */
export class StaticSceneGroup extends THREE.Group {
  #ready = false;
  #parent = null;
  #parentWorld = new Float64Array(16);
  #local = new Float64Array(16);
  #world = new Float64Array(16);

  invalidate() {
    this.#ready = false;
    this.#parent = null;
    return this;
  }

  add(...objects) {
    this.invalidate();
    return super.add(...objects);
  }

  remove(...objects) {
    this.invalidate();
    return super.remove(...objects);
  }

  clear() {
    this.invalidate();
    return super.clear();
  }

  copy(source, recursive = true) {
    super.copy(source, recursive);
    return this.invalidate();
  }

  updateMatrixWorld(force) {
    // 手动世界矩阵必须沿用原有Group语义；不把这种模式混入快照。
    if (
      this.matrixAutoUpdate === false ||
      this.matrixWorldAutoUpdate === false
    ) {
      this.invalidate();
      return super.updateMatrixWorld(force);
    }
    const explicitDirty = this.matrixWorldNeedsUpdate;
    if (this.matrixAutoUpdate) this.updateMatrix();
    const parent = this.parent;
    if (
      this.#ready &&
      !explicitDirty &&
      this.#parent === parent &&
      (parent === null ||
        equalElements(this.#parentWorld, parent.matrixWorld)) &&
      equalElements(this.#local, this.matrix) &&
      equalElements(this.#world, this.matrixWorld)
    ) {
      // updateMatrix自身置dirty，不代表不可变后代需要再走一遍；祖先force也不作失效。
      this.matrixWorldNeedsUpdate = false;
      return;
    }
    // 子节点可能抛错，不能让已清dirty的半次传播继续命中旧快照。
    this.invalidate();
    super.updateMatrixWorld(true);
    this.#parent = this.parent;
    if (this.parent !== null)
      this.#parentWorld.set(this.parent.matrixWorld.elements);
    this.#local.set(this.matrix.elements);
    this.#world.set(this.matrixWorld.elements);
    this.#ready = true;
  }
}
