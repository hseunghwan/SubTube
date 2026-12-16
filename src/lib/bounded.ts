/**
 * 크기 상한이 있는 Map 쓰기. 넣을 때마다 그 키를 맨 뒤로 옮기고, 넘치면 가장 오래전에 넣은 것부터 버린다.
 * 공유 캐시가 사용자 수에 따라 끝없이 자라지 않게 한다(1 GB 서버).
 */
export function setBounded<K, V>(map: Map<K, V>, key: K, value: V, max: number): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > max) map.delete(map.keys().next().value as K);
}
