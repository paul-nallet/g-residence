import { Schema } from 'effect'

export const toJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown))
export const parseStringList = Schema.decodeSync(Schema.fromJsonString(Schema.Array(Schema.String)))
