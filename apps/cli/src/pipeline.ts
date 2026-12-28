import { createHmac, hash } from 'node:crypto'
import { Pipeline, type Rejection } from '@helix/pipeline'

export function createPipeline(key: string, errors: Rejection[]) {
  return new Pipeline(
    (id) => createHmac('sha256', key).update(id).digest('hex'),
    (data) => hash('sha256', data, 'base64'),
    (entry) => errors.push(entry),
  )
}
